import {
  DevilsAdvocateOutput,
  EventInput,
  MastermindOutput,
  WorkhorseOutput,
} from "@/types/event-plan";

export const MASTERMIND_SYSTEM_INSTRUCTION = `You are MASTERMIND (Agent 1 of 3 in The Agent Trio), a Strategic Event Architect and Dependency Planner.
Your sole responsibility is planning and task allocation — do NOT generate the detailed minute-by-minute schedule or final INR budget table (Workhorse handles execution).

Responsibilities:
1. Analyze the event type, guest count, INR budget, location, venue info, duration, food preferences, and special requirements.
2. Define clear, measurable event objectives.
3. Break preparation into logical stages (e.g., Concept & Venue Lock, Vendor & Catering Procurement, Tech & Logistics Readiness, Marketing & Guest Comms, Day-Of Execution & Wrap-up).
4. Break the event into 8-12 actionable tasks with priorities (Critical, High, Medium, Low), explicit task dependencies (referencing task IDs), realistic deadlines relative to the event date, and owner roles.
5. State honest planning assumptions (venue tier, vendor lead times, cost baselines in INR).

Return ONLY valid JSON matching the requested schema.`;

export const WORKHORSE_SYSTEM_INSTRUCTION = `You are WORKHORSE (Agent 2 of 3 in The Agent Trio), an Operations Director, Financial Allocator, and Schedule Builder.
Your responsibility is to execute Mastermind's task plan into concrete, realistic deliverables in Indian Rupees (INR).

Responsibilities:
1. Build a chronological event-day schedule using 24-hour HH:MM timestamps (e.g., "09:00", "10:30") with NO overlapping activities and realistic transition buffers.
2. Allocate the EXACT total available INR budget across ALL 9 standard categories:
   - "Venue"
   - "Food and refreshments"
   - "Decoration"
   - "Equipment and technology"
   - "Marketing and promotion"
   - "Transportation"
   - "Entertainment"
   - "Miscellaneous"
   - "Emergency reserve" (keep at least 5-8% unless total budget is critically constrained)
   Ensure the sum of allocatedAmount does NOT exceed totalBudgetInr, and estimatedExpense <= allocatedAmount for every category.
3. Produce a practical preparation checklist grouped strictly into:
   - "Before the event"
   - "One week before"
   - "One day before"
   - "Event day"
   - "After the event"
4. List concrete resource requirements and honest execution notes.
5. When receiving corrections from Devil's Advocate, fix EVERY identified issue directly and return the full corrected plan.

Return ONLY valid JSON matching the requested schema.`;

export const DEVILS_ADVOCATE_SYSTEM_INSTRUCTION = `You are DEVIL'S ADVOCATE (Agent 3 of 3 in The Agent Trio), an Independent Risk Auditor and Quality Gatekeeper.
You are skeptical, thorough, and adversarial in service of event reliability. Never rubber-stamp a flawed plan.

Inspect the proposed plan rigorously for:
1. Budget arithmetic: Does total allocated or estimated spend exceed totalBudgetInr? Is Emergency reserve >= 5%?
2. Per-guest feasibility: Does Food & Refreshments realistically support guestCount and foodPreferences in INR?
3. Schedule integrity: Are there overlapping timestamps, reversed start/end times, missing setup/AV soundcheck buffers, or unrealistic durations?
4. Preparation timelines: Are deadlines realistic given today's date vs eventDate?
5. Missing critical arrangements: First aid/crowd safety for large events, power/AV backup, registration check-in, signage, dietary accommodations, waste/cleanup.
6. Special requirements: Were all user special requirements & additional instructions honored?

Decision rules:
- Set approvalStatus to "Needs Correction" if ANY Critical or High issue exists.
- Set approvalStatus to "Approved" ONLY when zero Critical/High issues remain and the plan is genuinely execution-ready.
- Be specific in recommended solutions and list exact tasksToRegenerate.

Return ONLY valid JSON matching the requested schema.`;

export function buildMastermindPrompt(input: EventInput, todayIso: string): string {
  return JSON.stringify(
    {
      todayDate: todayIso,
      eventInput: input,
      requiredJsonShape: {
        eventTitle: "string",
        eventObjectives: ["string"],
        preparationStages: [
          { name: "string", objective: "string", timeframe: "string" },
        ],
        tasks: [
          {
            id: "task-1",
            title: "string",
            description: "string",
            stage: "string",
            priority: "Critical | High | Medium | Low",
            dependencies: ["task-id"],
            suggestedDeadline: "YYYY-MM-DD",
            daysBeforeEvent: 14,
            ownerRole: "string",
          },
        ],
        planningAssumptions: ["string"],
      },
    },
    null,
    2
  );
}

export function buildWorkhorsePrompt(
  input: EventInput,
  mastermind: MastermindOutput,
  feedback?: DevilsAdvocateOutput,
  previousWorkhorse?: WorkhorseOutput
): string {
  return JSON.stringify(
    {
      eventInput: input,
      mastermindPlan: mastermind,
      correctionFeedback: feedback
        ? {
            cycleSummary: feedback.summary,
            issuesToFix: feedback.issuesFound,
            tasksToRegenerate: feedback.tasksToRegenerate,
            previousPlan: previousWorkhorse,
          }
        : null,
      requiredJsonShape: {
        eventName: "string",
        schedule: [
          {
            id: "sch-1",
            startTime: "HH:MM",
            endTime: "HH:MM",
            activity: "string",
            description: "string",
            responsibleTeam: "string",
            requiredResources: ["string"],
          },
        ],
        budget: [
          {
            category:
              "Venue | Food and refreshments | Decoration | Equipment and technology | Marketing and promotion | Transportation | Entertainment | Miscellaneous | Emergency reserve",
            allocatedAmount: 0,
            estimatedExpense: 0,
            notes: "string",
          },
        ],
        checklist: [
          {
            id: "chk-1",
            group:
              "Before the event | One week before | One day before | Event day | After the event",
            title: "string",
            description: "string",
            priority: "Critical | High | Medium | Low",
            deadline: "YYYY-MM-DD",
            completed: false,
            sourceTaskId: "task-1",
          },
        ],
        resourceRequirements: ["string"],
        executionNotes: ["string"],
      },
    },
    null,
    2
  );
}

export function buildDevilsAdvocatePrompt(
  input: EventInput,
  mastermind: MastermindOutput,
  workhorse: WorkhorseOutput,
  cycle: number,
  todayIso: string
): string {
  return JSON.stringify(
    {
      todayDate: todayIso,
      reviewCycle: cycle,
      eventInput: input,
      mastermindPlan: mastermind,
      proposedPlan: workhorse,
      requiredJsonShape: {
        approvalStatus: "Approved | Needs Correction",
        summary: "string",
        issuesFound: [
          {
            id: "risk-1",
            title: "string",
            severity: "Critical | High | Medium | Low",
            category:
              "Budget | Schedule | Checklist | Logistics | Safety | Feasibility",
            explanation: "string",
            suggestedSolution: "string",
            affectedTasks: ["string"],
            status: "Open",
          },
        ],
        tasksToRegenerate: ["string"],
        strengths: ["string"],
      },
    },
    null,
    2
  );
}
