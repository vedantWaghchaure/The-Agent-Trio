import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { deriveCorrectionHistory } from "@/lib/agent-insights";
import {
  detectScheduleConflicts,
  normalizeAndCalculateBudget,
  sortScheduleChronologically,
} from "@/lib/calculations";
import {
  AgentActivityEntry,
  ChangeLogEntry,
  ChecklistItem,
  EventInput,
  EventPlanRecord,
  MastermindOutput,
  PersistenceSource,
  ReviewIssue,
  ScheduleItem,
} from "@/types/event-plan";
import {
  AgentSimpleConfig,
  PromptAgentId,
  PromptTemplateId,
  PromptVersionRecord,
} from "@/types/prompt-studio";

export type DatabaseConnectionState =
  | "connected"
  | "not_configured"
  | "schema_missing"
  | "error";

export interface DatabaseHealthResult {
  status: DatabaseConnectionState;
  supabaseConfigured: boolean;
  persistenceSource: PersistenceSource;
  missingEnvVars: string[];
  requiredTables: string[];
  missingTables: string[];
  message: string;
  checkedAt: string;
}

export const REQUIRED_EVENT_TABLES = [
  "events",
  "event_schedules",
  "budget_allocations",
  "preparation_tasks",
  "agent_executions",
  "risk_reports",
  "agent_correction_history",
] as const;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getSupabaseCredentials(): {
  url: string | null;
  serviceKey: string | null;
} {
  const url =
    process.env.SUPABASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    null;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null;
  return {
    url: url && url.length > 0 ? url : null,
    serviceKey: serviceKey && serviceKey.length > 0 ? serviceKey : null,
  };
}

export function getMissingSupabaseEnvVars(): string[] {
  const { url, serviceKey } = getSupabaseCredentials();
  const missing: string[] = [];
  if (!url) missing.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!serviceKey) missing.push("SUPABASE_SERVICE_ROLE_KEY");
  return missing;
}

function getSupabaseServerClient(): SupabaseClient | null {
  const { url, serviceKey } = getSupabaseCredentials();
  if (!url || !serviceKey) {
    return null;
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseServerClient() !== null;
}

export function getActivePersistenceSource(): PersistenceSource {
  return isSupabaseConfigured() ? "supabase" : "local-demo";
}

function isMissingTableError(message: string, code?: string): boolean {
  const lower = message.toLowerCase();
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    lower.includes("does not exist") ||
    lower.includes("could not find the table") ||
    lower.includes("schema cache")
  );
}

/**
 * Verifies the actual Supabase PostgreSQL connection and ensures every required table exists.
 * Never falsely reports database persistence as active before verifying reachability.
 */
export async function testSupabaseConnection(): Promise<DatabaseHealthResult> {
  const checkedAt = new Date().toISOString();
  const missingEnvVars = getMissingSupabaseEnvVars();
  const requiredTables = [...REQUIRED_EVENT_TABLES];

  if (missingEnvVars.length > 0) {
    return {
      status: "not_configured",
      supabaseConfigured: false,
      persistenceSource: "local-demo",
      missingEnvVars,
      requiredTables,
      missingTables: [],
      message: `Supabase credentials not configured (${missingEnvVars.join(
        ", "
      )}). Running in Local Browser Session (Demo Persistence).`,
      checkedAt,
    };
  }

  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return {
      status: "not_configured",
      supabaseConfigured: false,
      persistenceSource: "local-demo",
      missingEnvVars,
      requiredTables,
      missingTables: [],
      message: "Supabase client could not be initialized.",
      checkedAt,
    };
  }

  try {
    const tableChecks = await Promise.all(
      REQUIRED_EVENT_TABLES.map(async (table) => {
        const { error } = await supabase
          .from(table)
          .select("id", { head: true, count: "exact" })
          .limit(1);
        return { table, error };
      })
    );

    const missingTables: string[] = [];
    for (const check of tableChecks) {
      if (!check.error) continue;
      if (isMissingTableError(check.error.message, check.error.code)) {
        missingTables.push(check.table);
      } else {
        return {
          status: "error",
          supabaseConfigured: false,
          persistenceSource: "local-demo",
          missingEnvVars: [],
          requiredTables,
          missingTables: [],
          message: `Supabase connection error (${check.table}): ${check.error.message}`,
          checkedAt,
        };
      }
    }

    if (missingTables.length > 0) {
      return {
        status: "schema_missing",
        supabaseConfigured: false,
        persistenceSource: "local-demo",
        missingEnvVars: [],
        requiredTables,
        missingTables,
        message: `Connected to Supabase, but required PostgreSQL table(s) are missing: ${missingTables.join(
          ", "
        )}. Run supabase/schema.sql in Supabase SQL Editor.`,
        checkedAt,
      };
    }

    return {
      status: "connected",
      supabaseConfigured: true,
      persistenceSource: "supabase",
      missingEnvVars: [],
      requiredTables,
      missingTables: [],
      message:
        "Supabase PostgreSQL verified and connected (all 7 core event tables & schemas ready).",
      checkedAt,
    };
  } catch (err) {
    return {
      status: "error",
      supabaseConfigured: false,
      persistenceSource: "local-demo",
      missingEnvVars: [],
      requiredTables,
      missingTables: [],
      message:
        err instanceof Error
          ? `Supabase connection failed: ${err.message}`
          : "Unexpected error testing Supabase connection.",
      checkedAt,
    };
  }
}

export async function saveEventPlanToDatabase(
  plan: EventPlanRecord
): Promise<{
  saved: boolean;
  source: PersistenceSource;
  savedAt?: string;
  error?: string;
}> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return {
      saved: false,
      source: "local-demo",
      error: "Supabase credentials are missing on the server.",
    };
  }

  if (!UUID_REGEX.test(plan.id)) {
    return {
      saved: false,
      source: "supabase",
      error: `Event ID "${plan.id}" is not a valid UUID for PostgreSQL primary key.`,
    };
  }

  const nowIso = new Date().toISOString();

  try {
    const { error: eventErr } = await supabase.from("events").upsert({
      id: plan.id,
      event_name: plan.eventName,
      event_type: plan.input.eventType,
      event_date: plan.input.eventDate,
      timezone: plan.timezone ?? "Asia/Kolkata",
      total_budget_inr: plan.input.totalBudgetInr,
      guest_count: plan.input.guestCount,
      location: plan.input.location ?? null,
      venue_info: plan.input.venueInfo ?? null,
      duration_hours: plan.input.durationHours ?? null,
      special_requirements: plan.input.specialRequirements ?? null,
      food_preferences: plan.input.foodPreferences ?? null,
      additional_instructions: plan.input.additionalInstructions ?? null,
      orchestration_status: plan.orchestrationStatus,
      review_cycles_completed: plan.reviewCyclesCompleted,
      engine_mode: plan.mode,
      mode_reason: plan.modeReason,
      mastermind_plan: plan.mastermind,
      resources: plan.resources,
      execution_notes: plan.executionNotes,
      created_at: plan.createdAt,
      updated_at: nowIso,
    });

    if (eventErr) {
      return { saved: false, source: "supabase", error: eventErr.message };
    }

    // Clear existing child rows cleanly for idempotent full plan save/update
    const deleteResults = await Promise.all([
      supabase.from("event_schedules").delete().eq("event_id", plan.id),
      supabase.from("budget_allocations").delete().eq("event_id", plan.id),
      supabase.from("preparation_tasks").delete().eq("event_id", plan.id),
      supabase.from("agent_executions").delete().eq("event_id", plan.id),
      supabase.from("risk_reports").delete().eq("event_id", plan.id),
      supabase
        .from("agent_correction_history")
        .delete()
        .eq("event_id", plan.id),
    ]);

    const deleteFailure = deleteResults.find((res) => res.error !== null);
    if (deleteFailure?.error) {
      return {
        saved: false,
        source: "supabase",
        error: `Failed clearing prior child records: ${deleteFailure.error.message}`,
      };
    }

    const insertOps: Array<{
      table: string;
      promise: PromiseLike<{ error: { message: string } | null }>;
    }> = [];

    if (plan.schedule.length > 0) {
      insertOps.push({
        table: "event_schedules",
        promise: supabase.from("event_schedules").insert(
          plan.schedule.map((s, idx) => ({
            event_id: plan.id,
            client_item_id: s.id,
            start_time: s.startTime,
            end_time: s.endTime,
            day_offset: s.dayOffset ?? 0,
            end_day_offset: s.endDayOffset ?? s.dayOffset ?? 0,
            crosses_midnight: Boolean(s.crossesMidnight),
            timezone: s.timezone ?? plan.timezone ?? "Asia/Kolkata",
            activity: s.activity,
            description: s.description,
            responsible_team: s.responsibleTeam,
            required_resources: s.requiredResources,
            source: s.source ?? "Workhorse",
            is_user_created: Boolean(s.isUserCreated),
            is_user_edited: Boolean(s.isUserEdited),
            sort_order: idx,
          }))
        ),
      });
    }

    if (plan.budget.length > 0) {
      insertOps.push({
        table: "budget_allocations",
        promise: supabase.from("budget_allocations").insert(
          plan.budget.map((b, idx) => ({
            event_id: plan.id,
            client_item_id: b.id,
            category: b.category,
            allocated_amount: b.allocatedAmount,
            estimated_expense: b.estimatedExpense,
            quoted_amount: b.quotedAmount,
            approved_amount: b.approvedAmount,
            actual_expense: b.actualExpense,
            expense_items: b.expenseItems,
            notes: b.notes,
            is_user_edited: Boolean(b.isUserEdited),
            sort_order: idx,
          }))
        ),
      });
    }

    if (plan.checklist.length > 0) {
      insertOps.push({
        table: "preparation_tasks",
        promise: supabase.from("preparation_tasks").insert(
          plan.checklist.map((c) => ({
            event_id: plan.id,
            client_item_id: c.id,
            stage_group: c.group,
            title: c.title,
            description: c.description,
            priority: c.priority,
            deadline: c.deadline,
            completed: c.completed,
            source_task_id: c.sourceTaskId ?? null,
            is_user_created: Boolean(c.isUserCreated),
            is_user_edited: Boolean(c.isUserEdited),
          }))
        ),
      });
    }

    if (plan.agentActivity.length > 0) {
      insertOps.push({
        table: "agent_executions",
        promise: supabase.from("agent_executions").insert(
          plan.agentActivity.map((a) => ({
            event_id: plan.id,
            step_order: a.stepOrder,
            agent_name: a.agent,
            cycle: a.cycle,
            status: a.status,
            duration_ms: a.durationMs,
            headline: a.headline,
            summary: a.summary,
            highlights: a.highlights,
            validation_status: a.validationStatus ?? null,
            handoff_to: a.handoffTo ?? null,
            sections_corrected: a.sectionsCorrected ?? [],
            review_feedback: a.reviewFeedback ?? [],
            input_received: a.inputReceived ?? null,
            raw_output: a.rawOutput ?? null,
            raw_payload: a.rawPayload ?? null,
            created_at: a.timestamp,
          }))
        ),
      });
    }

    if (plan.risks.length > 0) {
      insertOps.push({
        table: "risk_reports",
        promise: supabase.from("risk_reports").insert(
          plan.risks.map((r) => ({
            event_id: plan.id,
            client_item_id: r.id,
            title: r.title,
            severity: r.severity,
            category: r.category,
            explanation: r.explanation,
            suggested_solution: r.suggestedSolution,
            affected_tasks: r.affectedTasks,
            status: r.status,
          }))
        ),
      });
    }

    const correctionCycles = deriveCorrectionHistory(plan.agentActivity);
    const changeEntries = plan.changeHistory ?? [];
    const correctionRows = [
      ...correctionCycles.map((cc, idx) => ({
        event_id: plan.id,
        client_item_id: `cycle-${cc.cycle}`,
        record_type: "correction_cycle" as const,
        actor: "Devil's Advocate" as const,
        cycle_number: cc.cycle,
        section: "Regeneration",
        action: `Review Cycle ${cc.cycle} (${cc.subsequentResult})`,
        previous_value: null,
        updated_value: cc.subsequentResult,
        feedback_sent: cc.feedbackSent,
        sections_corrected: cc.sectionsCorrected,
        issues_detected: cc.issuesFound,
        outcome: cc.subsequentResult,
        sort_order: idx,
        created_at:
          cc.devilsAdvocateLog?.timestamp ||
          cc.workhorseLog?.timestamp ||
          nowIso,
      })),
      ...changeEntries.map((ch, idx) => ({
        event_id: plan.id,
        client_item_id: ch.id,
        record_type: "change_log" as const,
        actor: ch.actor,
        cycle_number: null,
        section: ch.section,
        action: ch.action,
        previous_value: ch.previousValue ?? null,
        updated_value: ch.updatedValue ?? null,
        feedback_sent: [],
        sections_corrected: [],
        issues_detected: [],
        outcome: null,
        sort_order: idx,
        created_at: ch.timestamp,
      })),
    ];

    if (correctionRows.length > 0) {
      insertOps.push({
        table: "agent_correction_history",
        promise: supabase.from("agent_correction_history").insert(correctionRows),
      });
    }

    const insertResults = await Promise.all(
      insertOps.map(async (op) => ({
        table: op.table,
        res: await op.promise,
      }))
    );

    const failedInsert = insertResults.find((r) => r.res.error !== null);
    if (failedInsert?.res.error) {
      return {
        saved: false,
        source: "supabase",
        error: `Failed saving ${failedInsert.table}: ${failedInsert.res.error.message}`,
      };
    }

    return { saved: true, source: "supabase", savedAt: nowIso };
  } catch (err) {
    return {
      saved: false,
      source: "supabase",
      error: err instanceof Error ? err.message : "Database write failed",
    };
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function hydrateEventRow(supabase: SupabaseClient, ev: any): Promise<EventPlanRecord> {
  const [schedRes, budgetRes, tasksRes, execRes, riskRes, histRes] =
    await Promise.all([
      supabase
        .from("event_schedules")
        .select("*")
        .eq("event_id", ev.id)
        .order("sort_order", { ascending: true }),
      supabase
        .from("budget_allocations")
        .select("*")
        .eq("event_id", ev.id)
        .order("sort_order", { ascending: true }),
      supabase.from("preparation_tasks").select("*").eq("event_id", ev.id),
      supabase
        .from("agent_executions")
        .select("*")
        .eq("event_id", ev.id)
        .order("step_order", { ascending: true }),
      supabase.from("risk_reports").select("*").eq("event_id", ev.id),
      supabase
        .from("agent_correction_history")
        .select("*")
        .eq("event_id", ev.id)
        .order("sort_order", { ascending: true }),
    ]);

  const input: EventInput = {
    eventName: ev.event_name,
    eventType: ev.event_type,
    eventDate: ev.event_date,
    totalBudgetInr: Number(ev.total_budget_inr),
    guestCount: Number(ev.guest_count),
    location: ev.location ?? undefined,
    venueInfo: ev.venue_info ?? undefined,
    durationHours: ev.duration_hours ? Number(ev.duration_hours) : undefined,
    specialRequirements: ev.special_requirements ?? undefined,
    foodPreferences: ev.food_preferences ?? undefined,
    additionalInstructions: ev.additional_instructions ?? undefined,
  };

  const schedule: ScheduleItem[] = sortScheduleChronologically(
    (schedRes.data ?? []).map((s) => ({
      id: s.client_item_id,
      startTime: s.start_time,
      endTime: s.end_time,
      dayOffset: typeof s.day_offset === "number" ? s.day_offset : 0,
      endDayOffset:
        typeof s.end_day_offset === "number"
          ? s.end_day_offset
          : typeof s.day_offset === "number"
          ? s.day_offset
          : 0,
      crossesMidnight: Boolean(s.crosses_midnight),
      timezone: s.timezone ?? ev.timezone ?? "Asia/Kolkata",
      activity: s.activity,
      description: s.description,
      responsibleTeam: s.responsible_team,
      requiredResources: Array.isArray(s.required_resources)
        ? s.required_resources
        : [],
      source: s.source === "User" ? "User" : "Workhorse",
      isUserCreated: Boolean(s.is_user_created),
      isUserEdited: Boolean(s.is_user_edited),
    }))
  );

  const calcBudget = normalizeAndCalculateBudget(
    (budgetRes.data ?? []).map((b) => ({
      id: b.client_item_id,
      category: b.category,
      allocatedAmount: Number(b.allocated_amount),
      estimatedExpense: Number(b.estimated_expense),
      quotedAmount: Number(b.quoted_amount ?? 0),
      approvedAmount: Number(b.approved_amount ?? 0),
      actualExpense: Number(b.actual_expense ?? 0),
      expenseItems: Array.isArray(b.expense_items) ? b.expense_items : [],
      notes: b.notes ?? "",
      isUserEdited: Boolean(b.is_user_edited),
    })),
    input.totalBudgetInr,
    input.guestCount
  );

  const checklist: ChecklistItem[] = (tasksRes.data ?? []).map((t) => ({
    id: t.client_item_id,
    group: t.stage_group,
    title: t.title,
    description: t.description,
    priority: t.priority,
    deadline: t.deadline,
    completed: Boolean(t.completed),
    sourceTaskId: t.source_task_id ?? undefined,
    isUserCreated: Boolean(t.is_user_created),
    isUserEdited: Boolean(t.is_user_edited),
  }));

  const agentActivity: AgentActivityEntry[] = (execRes.data ?? []).map((a) => ({
    id: a.id,
    stepOrder: a.step_order,
    agent: a.agent_name,
    cycle: a.cycle,
    status: a.status,
    timestamp: a.created_at,
    durationMs: a.duration_ms,
    headline: a.headline,
    summary: a.summary,
    highlights: Array.isArray(a.highlights) ? a.highlights : [],
    validationStatus: a.validation_status ?? undefined,
    handoffTo: a.handoff_to ?? undefined,
    sectionsCorrected: Array.isArray(a.sections_corrected)
      ? a.sections_corrected
      : undefined,
    reviewFeedback: Array.isArray(a.review_feedback)
      ? a.review_feedback
      : undefined,
    inputReceived: a.input_received ?? undefined,
    rawOutput: a.raw_output ?? undefined,
    rawPayload: a.raw_payload ?? undefined,
  }));

  const risks: ReviewIssue[] = (riskRes.data ?? []).map((r) => ({
    id: r.client_item_id,
    title: r.title,
    severity: r.severity,
    category: r.category,
    explanation: r.explanation,
    suggestedSolution: r.suggested_solution,
    affectedTasks: Array.isArray(r.affected_tasks) ? r.affected_tasks : [],
    status: r.status,
  }));

  const changeHistory: ChangeLogEntry[] = (histRes.data ?? [])
    .filter((h) => h.record_type === "change_log")
    .map((h) => ({
      id: h.client_item_id,
      timestamp: h.created_at,
      actor: h.actor,
      section: h.section,
      action: h.action,
      previousValue: h.previous_value ?? undefined,
      updatedValue: h.updated_value ?? undefined,
    }));

  return {
    id: ev.id,
    createdAt: ev.created_at,
    updatedAt: ev.updated_at,
    timezone: ev.timezone ?? "Asia/Kolkata",
    mode: ev.engine_mode,
    modeReason: ev.mode_reason,
    persistenceSource: "supabase",
    orchestrationStatus: ev.orchestration_status,
    reviewCyclesCompleted: ev.review_cycles_completed,
    maxReviewCycles: 3,
    input,
    eventName: ev.event_name,
    mastermind: ev.mastermind_plan as MastermindOutput,
    schedule,
    scheduleConflicts: detectScheduleConflicts(schedule),
    budget: calcBudget.categories,
    budgetSummary: calcBudget.summary,
    checklist,
    risks,
    resources: Array.isArray(ev.resources) ? ev.resources : [],
    executionNotes: Array.isArray(ev.execution_notes) ? ev.execution_notes : [],
    agentActivity,
    changeHistory,
  };
}

export async function listEventPlansFromDatabase(): Promise<{
  source: PersistenceSource;
  dbStatus: DatabaseConnectionState;
  plans: EventPlanRecord[];
  error?: string;
}> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return {
      source: "local-demo",
      dbStatus: "not_configured",
      plans: [],
    };
  }

  const { data: events, error } = await supabase
    .from("events")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(20);

  if (error) {
    const schemaMissing = isMissingTableError(error.message, error.code);
    return {
      source: "local-demo",
      dbStatus: schemaMissing ? "schema_missing" : "error",
      plans: [],
      error: schemaMissing
        ? "Supabase connected, but events table is missing. Run supabase/schema.sql first."
        : error.message,
    };
  }

  if (!events) {
    return { source: "supabase", dbStatus: "connected", plans: [] };
  }

  const hydrated = await Promise.all(
    events.map((ev) => hydrateEventRow(supabase, ev))
  );

  return { source: "supabase", dbStatus: "connected", plans: hydrated };
}

export async function getEventPlanFromDatabase(id: string): Promise<{
  found: boolean;
  source: PersistenceSource;
  plan?: EventPlanRecord;
  error?: string;
}> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return {
      found: false,
      source: "local-demo",
      error: "Supabase credentials not configured.",
    };
  }

  const { data: ev, error } = await supabase
    .from("events")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    return { found: false, source: "supabase", error: error.message };
  }
  if (!ev) {
    return { found: false, source: "supabase" };
  }

  const plan = await hydrateEventRow(supabase, ev);
  return { found: true, source: "supabase", plan };
}

export async function deleteEventPlanFromDatabase(id: string): Promise<{
  deleted: boolean;
  error?: string;
}> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return { deleted: false, error: "Supabase credentials not configured." };
  }
  const { error } = await supabase.from("events").delete().eq("id", id);
  if (error) {
    return { deleted: false, error: error.message };
  }
  return { deleted: true };
}

export async function listPromptVersionsFromDatabase(eventId: string): Promise<{
  source: PersistenceSource;
  versions: PromptVersionRecord[];
  error?: string;
}> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return { source: "local-demo", versions: [] };
  }

  const { data, error } = await supabase
    .from("prompt_versions")
    .select("*")
    .eq("event_id", eventId)
    .order("version_number", { ascending: false });

  if (error) {
    return { source: "local-demo", versions: [], error: error.message };
  }

  const versions: PromptVersionRecord[] = (data ?? []).map((row) => ({
    promptId: row.prompt_id,
    agent: row.agent_name as PromptAgentId,
    eventId: row.event_id,
    userId: row.user_id ?? undefined,
    versionNumber: Number(row.version_number),
    promptContent: row.prompt_content,
    customInstructions: row.custom_instructions ?? "",
    simpleConfig: (row.simple_config ?? {}) as AgentSimpleConfig,
    templateId: (row.template_id ?? undefined) as PromptTemplateId | undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    author: row.author ?? "Organizer",
    changeNote: row.change_note ?? undefined,
    isActive: Boolean(row.is_active),
  }));

  return { source: "supabase", versions };
}

export async function savePromptVersionToDatabase(
  record: PromptVersionRecord
): Promise<{
  saved: boolean;
  source: PersistenceSource;
  version?: PromptVersionRecord;
  error?: string;
}> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return { saved: false, source: "local-demo" };
  }

  try {
    await supabase
      .from("prompt_versions")
      .update({ is_active: false })
      .eq("event_id", record.eventId)
      .eq("agent_name", record.agent);

    const { error } = await supabase.from("prompt_versions").insert({
      prompt_id: record.promptId,
      event_id: record.eventId,
      user_id: record.userId ?? null,
      agent_name: record.agent,
      version_number: record.versionNumber,
      prompt_content: record.promptContent,
      custom_instructions: record.customInstructions,
      simple_config: record.simpleConfig,
      template_id: record.templateId ?? null,
      author: record.author,
      change_note: record.changeNote ?? null,
      is_active: true,
      created_at: record.createdAt,
      updated_at: record.updatedAt,
    });

    if (error) {
      return { saved: false, source: "supabase", error: error.message };
    }

    return { saved: true, source: "supabase", version: record };
  } catch (err) {
    return {
      saved: false,
      source: "supabase",
      error: err instanceof Error ? err.message : "Database save error.",
    };
  }
}
