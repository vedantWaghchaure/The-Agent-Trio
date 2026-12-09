# The Agent Trio — AI Event Planner

**Tagline:** *Three AI agents. One perfectly planned event.*  
**Built for:** PromptWars × Syntax Squad

## The Problem
Single-shot AI event plans often contain hidden mistakes: budget totals that don't add up, overlapping event-day sessions, missing safety/AV contingencies, or unrealistic per-guest catering allocations.

## Why Three Agents?
The Agent Trio separates planning, execution, and adversarial review into three independent agents connected by a bounded correction loop:

1. **Mastermind (Planning & Task Allocation):** Decomposes the event into objectives, preparation stages, dependency-linked tasks, priorities, owner roles, and deadlines.
2. **Workhorse (Execution & Plan Generation):** Builds a chronological 24h event-day schedule, a 9-category INR budget breakdown, a 5-phase preparation checklist, and resource requirements.
3. **Devil's Advocate (Risk Analysis & Quality Review):** Independently audits the proposed plan (combined with deterministic application-code checks) for schedule overlaps, budget overruns, missing emergency reserves, per-guest feasibility, and missing safety/AV tasks.

### Sequential Workflow & Correction Loop
`User Input → Mastermind → Workhorse → Devil's Advocate → Correction Loop (Max 3 Cycles) → Final Dashboard`

- If Devil's Advocate finds Critical or High issues, the plan status becomes `Needs Correction` and returns to Workhorse for targeted remediation.
- Approval (`Approved`) is only granted when zero Critical/High blockers remain.
- If blockers persist after 3 cycles (e.g., an unrealistically low budget for guest count), the system transparently marks `Completed With Warnings` and highlights unresolved issues in Risk Analysis.

## Stack
- **Frontend:** Next.js App Router, React, TypeScript, Tailwind CSS, Lucide React, Motion
- **Backend / Orchestration:** Next.js Route Handlers (SSE streaming), Zod validation, `@google/genai` (`gemini-4-hydrogen`)
- **Database (Optional):** Supabase PostgreSQL (`supabase/schema.sql`) with Row Level Security policies

## Local Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Optional: copy `.env.example` to `.env.local` and configure:
   - `GEMINI_API_KEY`: Enables Live Gemini AI mode (kept strictly server-side). Without it, the app runs in **Deterministic Demo Engine** mode so every feature remains testable.
   - `NEXT_PUBLIC_SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY`: Enables Supabase PostgreSQL persistence (run `supabase/schema.sql` in your Supabase SQL editor first). Without them, plans persist in clearly labelled **Local Browser Storage**.
3. Run development server:
   ```bash
   npm run dev
   ```

## Verification Checks
```bash
npm run lint
npx tsc --noEmit
npm run build
```

## Vercel Deployment
1. Push repository to GitHub (never commit `.env.local`).
2. Import the repository in Vercel.
3. Add `GEMINI_API_KEY` (and optional Supabase env vars) in Vercel Project Settings → Environment Variables.
4. Deploy with the default Next.js build preset.
