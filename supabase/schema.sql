-- ============================================================================
-- The Agent Trio (AI Event Planner) - Supabase PostgreSQL Schema
-- PromptWars x Syntax Squad
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Users profile table (linked to Supabase Auth users when enabled)
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique,
  full_name text,
  created_at timestamptz not null default now()
);

-- 2. Events table (core event metadata, inputs, timezone, and orchestration summary)
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete set null,
  event_name text not null,
  event_type text not null check (
    event_type in (
      'College Fest',
      'Workshop',
      'Birthday Party',
      'Conference',
      'Seminar',
      'Wedding',
      'Custom Event'
    )
  ),
  event_date date not null,
  timezone text not null default 'Asia/Kolkata',
  total_budget_inr numeric(14, 2) not null check (total_budget_inr > 0),
  guest_count integer not null check (guest_count >= 1),
  location text,
  venue_info text,
  duration_hours numeric(5, 2),
  special_requirements text,
  food_preferences text,
  additional_instructions text,
  orchestration_status text not null check (
    orchestration_status in (
      'Planning',
      'Executing',
      'Reviewing',
      'Needs Correction',
      'Approved',
      'Completed With Warnings',
      'Failed'
    )
  ),
  review_cycles_completed integer not null default 1 check (review_cycles_completed >= 0 and review_cycles_completed <= 3),
  engine_mode text not null check (engine_mode in ('live-ai', 'demo-engine', 'fallback-demo')),
  mode_reason text not null default '',
  mastermind_plan jsonb not null,
  resources jsonb not null default '[]'::jsonb,
  execution_notes jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Event schedules table (multi-day, midnight-crossing, timezone & user-edit flags)
create table if not exists public.event_schedules (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  client_item_id text not null,
  start_time text not null,
  end_time text not null,
  day_offset integer not null default 0,
  end_day_offset integer,
  crosses_midnight boolean not null default false,
  timezone text default 'Asia/Kolkata',
  activity text not null,
  description text not null,
  responsible_team text not null,
  required_resources jsonb not null default '[]'::jsonb,
  source text default 'Workhorse',
  is_user_created boolean not null default false,
  is_user_edited boolean not null default false,
  sort_order integer not null default 0
);

-- 4. Budget allocations table (allocations, estimates, quotes, approvals, actuals, itemized lines)
create table if not exists public.budget_allocations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  client_item_id text not null,
  category text not null,
  allocated_amount numeric(14, 2) not null check (allocated_amount >= 0),
  estimated_expense numeric(14, 2) not null check (estimated_expense >= 0),
  quoted_amount numeric(14, 2) not null default 0 check (quoted_amount >= 0),
  approved_amount numeric(14, 2) not null default 0 check (approved_amount >= 0),
  actual_expense numeric(14, 2) not null default 0 check (actual_expense >= 0),
  expense_items jsonb not null default '[]'::jsonb,
  notes text not null default '',
  is_user_edited boolean not null default false,
  sort_order integer not null default 0
);

-- 5. Preparation tasks (checklist) table
create table if not exists public.preparation_tasks (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  client_item_id text not null,
  stage_group text not null check (
    stage_group in (
      'Before the event',
      'One week before',
      'One day before',
      'Event day',
      'After the event'
    )
  ),
  title text not null,
  description text not null,
  priority text not null check (priority in ('Critical', 'High', 'Medium', 'Low')),
  deadline text not null,
  completed boolean not null default false,
  source_task_id text,
  is_user_created boolean not null default false,
  is_user_edited boolean not null default false
);

-- 6. Agent execution logs table (transparent audit trail)
create table if not exists public.agent_executions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  step_order integer not null,
  agent_name text not null check (agent_name in ('Mastermind', 'Workhorse', 'Devil''s Advocate', 'System')),
  cycle integer not null default 0,
  status text not null,
  duration_ms integer not null default 0,
  headline text not null,
  summary text not null,
  highlights jsonb not null default '[]'::jsonb,
  validation_status text,
  handoff_to text,
  sections_corrected jsonb not null default '[]'::jsonb,
  review_feedback jsonb not null default '[]'::jsonb,
  input_received jsonb,
  raw_output jsonb,
  raw_payload jsonb,
  created_at timestamptz not null default now()
);

-- 7. Risk reviews table (Devil's Advocate findings)
create table if not exists public.risk_reports (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  client_item_id text not null,
  title text not null,
  severity text not null check (severity in ('Critical', 'High', 'Medium', 'Low')),
  category text not null,
  explanation text not null,
  suggested_solution text not null,
  affected_tasks jsonb not null default '[]'::jsonb,
  status text not null check (status in ('Open', 'Mitigated', 'Resolved', 'Unresolved'))
);

-- 8. Agent correction history & change log table
create table if not exists public.agent_correction_history (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  client_item_id text not null,
  record_type text not null check (record_type in ('correction_cycle', 'change_log')),
  actor text not null check (actor in ('User', 'Mastermind', 'Workhorse', 'Devil''s Advocate', 'System')),
  cycle_number integer,
  section text not null,
  action text not null,
  previous_value text,
  updated_value text,
  feedback_sent jsonb not null default '[]'::jsonb,
  sections_corrected jsonb not null default '[]'::jsonb,
  issues_detected jsonb not null default '[]'::jsonb,
  outcome text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- 9. Prompt versions table (Feature 14: Prompt Studio versioned storage)
create table if not exists public.prompt_versions (
  id uuid primary key default gen_random_uuid(),
  prompt_id text not null,
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid references public.users(id) on delete set null,
  agent_name text not null check (agent_name in ('Mastermind', 'Workhorse', 'Devil''s Advocate')),
  version_number integer not null check (version_number >= 1),
  prompt_content text not null,
  custom_instructions text not null default '',
  simple_config jsonb not null default '{}'::jsonb,
  template_id text,
  author text not null default 'Organizer',
  change_note text,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, agent_name, version_number)
);

-- Safe idempotent column upgrades for existing deployments
alter table public.events add column if not exists timezone text not null default 'Asia/Kolkata';

alter table public.event_schedules add column if not exists day_offset integer not null default 0;
alter table public.event_schedules add column if not exists end_day_offset integer;
alter table public.event_schedules add column if not exists crosses_midnight boolean not null default false;
alter table public.event_schedules add column if not exists timezone text default 'Asia/Kolkata';
alter table public.event_schedules add column if not exists source text default 'Workhorse';
alter table public.event_schedules add column if not exists is_user_created boolean not null default false;
alter table public.event_schedules add column if not exists is_user_edited boolean not null default false;

alter table public.budget_allocations add column if not exists quoted_amount numeric(14, 2) not null default 0;
alter table public.budget_allocations add column if not exists approved_amount numeric(14, 2) not null default 0;
alter table public.budget_allocations add column if not exists actual_expense numeric(14, 2) not null default 0;
alter table public.budget_allocations add column if not exists expense_items jsonb not null default '[]'::jsonb;
alter table public.budget_allocations add column if not exists is_user_edited boolean not null default false;

alter table public.preparation_tasks add column if not exists is_user_created boolean not null default false;
alter table public.preparation_tasks add column if not exists is_user_edited boolean not null default false;

alter table public.agent_executions add column if not exists validation_status text;
alter table public.agent_executions add column if not exists handoff_to text;
alter table public.agent_executions add column if not exists sections_corrected jsonb not null default '[]'::jsonb;
alter table public.agent_executions add column if not exists review_feedback jsonb not null default '[]'::jsonb;
alter table public.agent_executions add column if not exists input_received jsonb;
alter table public.agent_executions add column if not exists raw_output jsonb;

-- Indexes for fast dashboard queries
create index if not exists idx_events_user_created on public.events (user_id, created_at desc);
create index if not exists idx_schedules_event on public.event_schedules (event_id, sort_order);
create index if not exists idx_budget_event on public.budget_allocations (event_id, sort_order);
create index if not exists idx_tasks_event on public.preparation_tasks (event_id);
create index if not exists idx_executions_event on public.agent_executions (event_id, step_order);
create index if not exists idx_risks_event on public.risk_reports (event_id);
create index if not exists idx_correction_history_event on public.agent_correction_history (event_id, sort_order);
create index if not exists idx_prompt_versions_lookup on public.prompt_versions (event_id, agent_name, version_number desc);

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================
alter table public.users enable row level security;
alter table public.events enable row level security;
alter table public.event_schedules enable row level security;
alter table public.budget_allocations enable row level security;
alter table public.preparation_tasks enable row level security;
alter table public.agent_executions enable row level security;
alter table public.risk_reports enable row level security;
alter table public.agent_correction_history enable row level security;
alter table public.prompt_versions enable row level security;

-- Drop & recreate policies cleanly for idempotent re-runs
drop policy if exists "Users manage own profile" on public.users;
create policy "Users manage own profile"
  on public.users for all
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Users manage own events" on public.events;
create policy "Users manage own events"
  on public.events for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage own schedules" on public.event_schedules;
create policy "Users manage own schedules"
  on public.event_schedules for all
  using (exists (select 1 from public.events e where e.id = event_id and e.user_id = auth.uid()))
  with check (exists (select 1 from public.events e where e.id = event_id and e.user_id = auth.uid()));

drop policy if exists "Users manage own budget allocations" on public.budget_allocations;
create policy "Users manage own budget allocations"
  on public.budget_allocations for all
  using (exists (select 1 from public.events e where e.id = event_id and e.user_id = auth.uid()))
  with check (exists (select 1 from public.events e where e.id = event_id and e.user_id = auth.uid()));

drop policy if exists "Users manage own preparation tasks" on public.preparation_tasks;
create policy "Users manage own preparation tasks"
  on public.preparation_tasks for all
  using (exists (select 1 from public.events e where e.id = event_id and e.user_id = auth.uid()))
  with check (exists (select 1 from public.events e where e.id = event_id and e.user_id = auth.uid()));

drop policy if exists "Users manage own agent executions" on public.agent_executions;
create policy "Users manage own agent executions"
  on public.agent_executions for all
  using (exists (select 1 from public.events e where e.id = event_id and e.user_id = auth.uid()))
  with check (exists (select 1 from public.events e where e.id = event_id and e.user_id = auth.uid()));

drop policy if exists "Users manage own risk reports" on public.risk_reports;
create policy "Users manage own risk reports"
  on public.risk_reports for all
  using (exists (select 1 from public.events e where e.id = event_id and e.user_id = auth.uid()))
  with check (exists (select 1 from public.events e where e.id = event_id and e.user_id = auth.uid()));

drop policy if exists "Users manage own correction history" on public.agent_correction_history;
create policy "Users manage own correction history"
  on public.agent_correction_history for all
  using (exists (select 1 from public.events e where e.id = event_id and e.user_id = auth.uid()))
  with check (exists (select 1 from public.events e where e.id = event_id and e.user_id = auth.uid()));

drop policy if exists "Users manage own prompt versions" on public.prompt_versions;
create policy "Users manage own prompt versions"
  on public.prompt_versions for all
  using (exists (select 1 from public.events e where e.id = event_id and e.user_id = auth.uid()))
  with check (exists (select 1 from public.events e where e.id = event_id and e.user_id = auth.uid()));
