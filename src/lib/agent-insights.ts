import { formatINR } from "@/lib/calculations";
import {
  AgentActivityEntry,
  DevilsAdvocateOutput,
  EventInput,
  EventPlanRecord,
  OrchestrationStatus,
  ReviewIssue,
} from "@/types/event-plan";

export type AgentPanelStatus =
  | "Waiting"
  | "Running"
  | "Completed"
  | "Needs Correction"
  | "Approved"
  | "Failed";

export type HeaderStatusBadge =
  | "Planning"
  | "In Progress"
  | "Under Review"
  | "Approved"
  | "Needs Attention"
  | "Completed";

export interface MastermindPanelState {
  agent: "Mastermind";
  status: AgentPanelStatus;
  tasksCreated: number;
  stagesCount: number;
  objectivesCount: number;
  inputSummary: string;
  validationStatus: string;
  lastExecutionResult: string;
  lastTimestamp?: string;
  durationMs?: number;
  logs: AgentActivityEntry[];
}

export interface WorkhorsePanelState {
  agent: "Workhorse";
  status: AgentPanelStatus;
  scheduleSummary: string;
  budgetStatus: string;
  checklistStatus: string;
  inputSummary: string;
  validationStatus: string;
  executionResult: string;
  cyclesExecuted: number;
  lastTimestamp?: string;
  durationMs?: number;
  logs: AgentActivityEntry[];
}

export interface DevilsAdvocatePanelState {
  agent: "Devil's Advocate";
  status: AgentPanelStatus;
  issuesDetectedCount: number;
  criticalCount: number;
  warningCount: number;
  inputSummary: string;
  validationStatus: string;
  correctionsRequested: string[];
  finalApprovalStatus: string;
  lastTimestamp?: string;
  durationMs?: number;
  logs: AgentActivityEntry[];
}

export interface AgentWorkspaceSnapshot {
  mastermind: MastermindPanelState;
  workhorse: WorkhorsePanelState;
  devilsAdvocate: DevilsAdvocatePanelState;
}

export interface TimelineStageItem {
  id: string;
  stepLabel: string;
  title: string;
  agentLabel: string;
  status: AgentPanelStatus | "Skipped";
  timestamp?: string;
  durationMs?: number;
  description: string;
  highlights: string[];
  details?: unknown;
}

export interface CorrectionCycleSummary {
  cycle: number;
  workhorseLog?: AgentActivityEntry;
  devilsAdvocateLog?: AgentActivityEntry;
  sectionsCorrected: string[];
  issuesFound: ReviewIssue[];
  feedbackSent: string[];
  subsequentResult: string;
}

export function deriveHeaderStatusBadge(plan: EventPlanRecord): HeaderStatusBadge {
  const hasScheduleConflicts = plan.scheduleConflicts.length > 0;
  const hasBudgetOverrun =
    plan.budgetSummary.isAllocatedOverBudget ||
    plan.budgetSummary.isExpenseOverBudget ||
    plan.budgetSummary.isActualOverBudget;

  if (
    plan.orchestrationStatus === "Completed With Warnings" ||
    plan.orchestrationStatus === "Failed" ||
    plan.orchestrationStatus === "Needs Correction" ||
    hasScheduleConflicts ||
    hasBudgetOverrun
  ) {
    return "Needs Attention";
  }

  if (plan.orchestrationStatus === "Planning") return "Planning";
  if (plan.orchestrationStatus === "Executing") return "In Progress";
  if (plan.orchestrationStatus === "Reviewing") return "Under Review";

  const totalTasks = plan.checklist.length;
  const completedTasks = plan.checklist.filter((c) => c.completed).length;
  if (
    plan.orchestrationStatus === "Approved" &&
    totalTasks > 0 &&
    completedTasks === totalTasks
  ) {
    return "Completed";
  }

  return "Approved";
}

function getLatestLog(
  logs: AgentActivityEntry[],
  agent: AgentActivityEntry["agent"]
): AgentActivityEntry | undefined {
  const matching = logs.filter((l) => l.agent === agent);
  return matching[matching.length - 1];
}

export function deriveCorrectionHistory(
  logs: AgentActivityEntry[]
): CorrectionCycleSummary[] {
  const cycleNums = Array.from(
    new Set(logs.filter((l) => l.cycle > 0).map((l) => l.cycle))
  ).sort((a, b) => a - b);

  return cycleNums.map((cycle) => {
    const wh = logs.find((l) => l.agent === "Workhorse" && l.cycle === cycle);
    const da = logs.find(
      (l) => l.agent === "Devil's Advocate" && l.cycle === cycle
    );
    const daPayload = da?.rawPayload as DevilsAdvocateOutput | undefined;
    const issues = Array.isArray(daPayload?.issuesFound)
      ? daPayload.issuesFound
      : [];

    return {
      cycle,
      workhorseLog: wh,
      devilsAdvocateLog: da,
      sectionsCorrected: wh?.sectionsCorrected ?? [],
      issuesFound: issues,
      feedbackSent:
        da?.reviewFeedback ??
        issues.map((i) => `[${i.severity}] ${i.title}: ${i.suggestedSolution}`),
      subsequentResult: da
        ? `${da.status} — ${da.headline}`
        : "Awaiting Devil's Advocate review",
    };
  });
}

export function deriveAgentWorkspaceFromPlan(
  plan: EventPlanRecord
): AgentWorkspaceSnapshot {
  const mmLogs = plan.agentActivity.filter((l) => l.agent === "Mastermind");
  const whLogs = plan.agentActivity.filter((l) => l.agent === "Workhorse");
  const daLogs = plan.agentActivity.filter(
    (l) => l.agent === "Devil's Advocate"
  );

  const lastMm = mmLogs[mmLogs.length - 1];
  const lastWh = whLogs[whLogs.length - 1];
  const lastDa = daLogs[daLogs.length - 1];

  const mastermindStatus: AgentPanelStatus =
    plan.orchestrationStatus === "Failed" && !lastMm
      ? "Failed"
      : lastMm
      ? "Completed"
      : "Waiting";

  let workhorseStatus: AgentPanelStatus = "Waiting";
  if (lastWh) {
    workhorseStatus =
      lastDa?.status === "Needs Correction" &&
      lastWh.cycle <= lastDa.cycle
        ? "Needs Correction"
        : "Completed";
  } else if (plan.orchestrationStatus === "Failed") {
    workhorseStatus = "Failed";
  }

  let daStatus: AgentPanelStatus = "Waiting";
  if (lastDa) {
    if (lastDa.status === "Approved" && plan.orchestrationStatus === "Approved") {
      daStatus = "Approved";
    } else if (
      lastDa.status === "Needs Correction" ||
      lastDa.status === "Completed With Warnings"
    ) {
      daStatus = "Needs Correction";
    } else if (lastDa.status === "Failed") {
      daStatus = "Failed";
    } else {
      daStatus = "Completed";
    }
  } else if (plan.orchestrationStatus === "Failed") {
    daStatus = "Failed";
  }

  const daPayload = lastDa?.rawPayload as DevilsAdvocateOutput | undefined;
  const issuesList =
    daPayload && Array.isArray(daPayload.issuesFound)
      ? daPayload.issuesFound
      : plan.risks;
  const criticalCount = issuesList.filter(
    (r) => r.severity === "Critical"
  ).length;
  const warningCount = issuesList.filter(
    (r) => r.severity !== "Critical"
  ).length;

  const correctionsRequested = Array.from(
    new Set(
      daLogs.flatMap((log) => {
        const p = log.rawPayload as DevilsAdvocateOutput | undefined;
        if (!p || !Array.isArray(p.issuesFound)) return [];
        return p.issuesFound.map((i) => `[${i.severity}] ${i.title}`);
      })
    )
  );

  const firstTime = plan.schedule[0]?.startTime ?? "—";
  const lastTime = plan.schedule[plan.schedule.length - 1]?.endTime ?? "—";

  return {
    mastermind: {
      agent: "Mastermind",
      status: mastermindStatus,
      tasksCreated: plan.mastermind.tasks.length,
      stagesCount: plan.mastermind.preparationStages.length,
      objectivesCount: plan.mastermind.eventObjectives.length,
      inputSummary: `${plan.input.eventType} • ${plan.input.guestCount} guests • ${formatINR(plan.input.totalBudgetInr)} on ${plan.input.eventDate}`,
      validationStatus: lastMm?.validationStatus ?? "Passed",
      lastExecutionResult:
        lastMm?.headline ?? "Awaiting event requirements...",
      lastTimestamp: lastMm?.timestamp,
      durationMs: lastMm?.durationMs,
      logs: mmLogs,
    },
    workhorse: {
      agent: "Workhorse",
      status: workhorseStatus,
      scheduleSummary: `${plan.schedule.length} chronological blocks (${firstTime}–${lastTime}), ${plan.scheduleConflicts.length} overlap(s)`,
      budgetStatus: `Allocated ${formatINR(plan.budgetSummary.totalAllocated)} across ${plan.budget.length} categories (${plan.budgetSummary.isAllocatedOverBudget ? "Overrun" : "Within Cap"})`,
      checklistStatus: `${plan.checklist.length} tasks generated across 5 execution phases`,
      inputSummary:
        whLogs.length > 1
          ? `Mastermind (${plan.mastermind.tasks.length} tasks) + Cycle ${whLogs.length - 1} Devil's Advocate feedback`
          : `Mastermind (${plan.mastermind.tasks.length} tasks across ${plan.mastermind.preparationStages.length} stages)`,
      validationStatus: lastWh?.validationStatus ?? "Passed",
      executionResult: lastWh?.headline ?? "Waiting for Mastermind plan...",
      cyclesExecuted: whLogs.length,
      lastTimestamp: lastWh?.timestamp,
      durationMs: lastWh?.durationMs,
      logs: whLogs,
    },
    devilsAdvocate: {
      agent: "Devil's Advocate",
      status: daStatus,
      issuesDetectedCount: issuesList.length,
      criticalCount,
      warningCount,
      inputSummary: `Cycle ${plan.reviewCyclesCompleted} draft (${plan.schedule.length} slots, ${formatINR(plan.budgetSummary.totalAllocated)} allocated, ${plan.checklist.length} tasks)`,
      validationStatus: lastDa?.validationStatus ?? "Passed",
      correctionsRequested,
      finalApprovalStatus:
        plan.orchestrationStatus === "Approved"
          ? `Approved (Cycle ${plan.reviewCyclesCompleted}/${plan.maxReviewCycles})`
          : plan.orchestrationStatus === "Completed With Warnings"
          ? `NEEDS ATTENTION — Completed With Warnings (${plan.reviewCyclesCompleted}/${plan.maxReviewCycles} cycles)`
          : lastDa?.status ?? "Pending Review",
      lastTimestamp: lastDa?.timestamp,
      durationMs: lastDa?.durationMs,
      logs: daLogs,
    },
  };
}

export function deriveLiveAgentWorkspace(options: {
  input?: EventInput | null;
  liveStatus: OrchestrationStatus;
  liveCycle: number;
  liveLogs: AgentActivityEntry[];
}): AgentWorkspaceSnapshot {
  const { input, liveStatus, liveCycle, liveLogs } = options;
  const mmLogs = liveLogs.filter((l) => l.agent === "Mastermind");
  const whLogs = liveLogs.filter((l) => l.agent === "Workhorse");
  const daLogs = liveLogs.filter((l) => l.agent === "Devil's Advocate");

  const lastMm = getLatestLog(liveLogs, "Mastermind");
  const lastWh = getLatestLog(liveLogs, "Workhorse");
  const lastDa = getLatestLog(liveLogs, "Devil's Advocate");

  const mastermindStatus: AgentPanelStatus = lastMm
    ? "Completed"
    : liveStatus === "Planning"
    ? "Running"
    : liveStatus === "Failed"
    ? "Failed"
    : "Waiting";

  let workhorseStatus: AgentPanelStatus = "Waiting";
  if (liveStatus === "Executing") {
    workhorseStatus = "Running";
  } else if (lastWh) {
    workhorseStatus =
      liveStatus === "Needs Correction" ? "Needs Correction" : "Completed";
  } else if (liveStatus === "Failed") {
    workhorseStatus = "Failed";
  }

  let daStatus: AgentPanelStatus = "Waiting";
  if (liveStatus === "Reviewing") {
    daStatus = "Running";
  } else if (lastDa) {
    daStatus =
      lastDa.status === "Approved"
        ? "Approved"
        : lastDa.status === "Needs Correction" ||
          lastDa.status === "Completed With Warnings"
        ? "Needs Correction"
        : "Completed";
  } else if (liveStatus === "Failed") {
    daStatus = "Failed";
  }

  const daPayload = lastDa?.rawPayload as DevilsAdvocateOutput | undefined;
  const issuesList = daPayload?.issuesFound ?? [];

  return {
    mastermind: {
      agent: "Mastermind",
      status: mastermindStatus,
      tasksCreated: 0,
      stagesCount: 0,
      objectivesCount: 0,
      inputSummary: input
        ? `${input.eventType} • ${input.guestCount} guests • ${formatINR(input.totalBudgetInr)}`
        : "Waiting for brief",
      validationStatus: lastMm?.validationStatus ?? "Pending",
      lastExecutionResult:
        lastMm?.headline ??
        (mastermindStatus === "Running"
          ? "Decomposing event requirements & dependencies..."
          : "Waiting for user brief"),
      lastTimestamp: lastMm?.timestamp,
      durationMs: lastMm?.durationMs,
      logs: mmLogs,
    },
    workhorse: {
      agent: "Workhorse",
      status: workhorseStatus,
      scheduleSummary:
        lastWh?.highlights[0] ??
        (workhorseStatus === "Running"
          ? `Generating schedule & budget (Cycle ${Math.max(1, liveCycle)})...`
          : "Pending Mastermind handoff"),
      budgetStatus: lastWh?.summary ?? "Pending execution",
      checklistStatus: lastWh?.highlights[1] ?? "Pending execution",
      inputSummary:
        liveCycle > 1
          ? `Mastermind plan + Cycle ${liveCycle - 1} Devil's Advocate feedback`
          : "Mastermind structured task plan",
      validationStatus: lastWh?.validationStatus ?? "Pending",
      executionResult: lastWh?.headline ?? "Waiting...",
      cyclesExecuted: whLogs.length,
      lastTimestamp: lastWh?.timestamp,
      durationMs: lastWh?.durationMs,
      logs: whLogs,
    },
    devilsAdvocate: {
      agent: "Devil's Advocate",
      status: daStatus,
      issuesDetectedCount: issuesList.length,
      criticalCount: issuesList.filter((i) => i.severity === "Critical").length,
      warningCount: issuesList.filter((i) => i.severity !== "Critical").length,
      inputSummary: lastWh
        ? `Workhorse Cycle ${lastWh.cycle} output`
        : "Waiting for Workhorse output",
      validationStatus: lastDa?.validationStatus ?? "Pending",
      correctionsRequested: issuesList.map(
        (i) => `[${i.severity}] ${i.title}`
      ),
      finalApprovalStatus:
        liveStatus === "Reviewing"
          ? `Auditing Cycle ${Math.max(1, liveCycle)}...`
          : lastDa?.status ?? "Waiting for Workhorse output",
      lastTimestamp: lastDa?.timestamp,
      durationMs: lastDa?.durationMs,
      logs: daLogs,
    },
  };
}

export function deriveCollaborationTimeline(options: {
  input: EventInput;
  createdAt?: string;
  logs: AgentActivityEntry[];
  orchestrationStatus: OrchestrationStatus;
  reviewCyclesCompleted: number;
  maxReviewCycles: number;
  unresolvedIssuesCount?: number;
  isLive?: boolean;
}): TimelineStageItem[] {
  const {
    input,
    createdAt,
    logs,
    orchestrationStatus,
    reviewCyclesCompleted,
    maxReviewCycles,
    unresolvedIssuesCount = 0,
    isLive = false,
  } = options;

  const mmLog = logs.find((l) => l.agent === "Mastermind");
  const whCycle1 = logs.find((l) => l.agent === "Workhorse" && l.cycle === 1);
  const daCycle1 = logs.find(
    (l) => l.agent === "Devil's Advocate" && l.cycle === 1
  );
  const loopLogs = logs.filter((l) => l.cycle >= 2);
  const lastDa = [...logs]
    .reverse()
    .find((l) => l.agent === "Devil's Advocate");

  const stages: TimelineStageItem[] = [
    {
      id: "stage-input",
      stepLabel: "USER INPUT",
      title: "Event Brief Validated",
      agentLabel: "Organizer",
      status: "Completed",
      timestamp: createdAt,
      description: `${input.eventType} for ${input.guestCount} guests on ${input.eventDate} with ${formatINR(input.totalBudgetInr)} available budget.`,
      highlights: [
        input.location ? `Location: ${input.location}` : "Location: Unspecified",
        input.venueInfo ? `Venue: ${input.venueInfo}` : "Venue: Unspecified",
        input.foodPreferences
          ? `Food: ${input.foodPreferences}`
          : "Food: Standard assumption",
        ...(input.specialRequirements
          ? [`Special requirement: ${input.specialRequirements}`]
          : []),
      ],
      details: input,
    },
    {
      id: "stage-mastermind",
      stepLabel: "1. MASTERMIND",
      title: mmLog
        ? mmLog.headline
        : isLive && orchestrationStatus === "Planning"
        ? "Analyzing requirements & building dependency graph..."
        : "Waiting for Mastermind",
      agentLabel: "Mastermind",
      status: mmLog
        ? "Completed"
        : isLive && orchestrationStatus === "Planning"
        ? "Running"
        : orchestrationStatus === "Failed"
        ? "Failed"
        : "Waiting",
      timestamp: mmLog?.timestamp,
      durationMs: mmLog?.durationMs,
      description:
        mmLog?.summary ??
        "Breaks the event into prioritized stages, task dependencies, and backward deadlines.",
      highlights: mmLog?.highlights ?? [],
      details: mmLog?.rawPayload,
    },
    {
      id: "stage-workhorse",
      stepLabel: "2. WORKHORSE",
      title: whCycle1
        ? whCycle1.headline
        : isLive && orchestrationStatus === "Executing"
        ? "Drafting chronological schedule, INR budget & checklist..."
        : "Waiting for Mastermind handoff",
      agentLabel: "Workhorse",
      status: whCycle1
        ? "Completed"
        : isLive && orchestrationStatus === "Executing"
        ? "Running"
        : orchestrationStatus === "Failed"
        ? "Failed"
        : "Waiting",
      timestamp: whCycle1?.timestamp,
      durationMs: whCycle1?.durationMs,
      description:
        whCycle1?.summary ??
        "Executes Mastermind tasks into a structured schedule, 9-category INR budget, and checklist.",
      highlights: whCycle1?.highlights ?? [],
      details: whCycle1?.rawPayload,
    },
    {
      id: "stage-da",
      stepLabel: "3. DEVIL'S ADVOCATE",
      title: daCycle1
        ? daCycle1.headline
        : isLive && orchestrationStatus === "Reviewing"
        ? "Auditing budget math, overlaps & safety gaps..."
        : "Waiting for Workhorse draft",
      agentLabel: "Devil's Advocate",
      status: daCycle1
        ? daCycle1.status === "Approved"
          ? "Approved"
          : "Needs Correction"
        : isLive && orchestrationStatus === "Reviewing"
        ? "Running"
        : orchestrationStatus === "Failed"
        ? "Failed"
        : "Waiting",
      timestamp: daCycle1?.timestamp,
      durationMs: daCycle1?.durationMs,
      description:
        daCycle1?.summary ??
        "Independently checks budget arithmetic, schedule conflicts, and missing arrangements.",
      highlights: daCycle1?.highlights ?? [],
      details: daCycle1?.rawPayload,
    },
    {
      id: "stage-loop",
      stepLabel: "4. CORRECTION LOOP",
      title:
        loopLogs.length > 0
          ? `${Math.max(1, reviewCyclesCompleted - 1)} correction cycle(s) executed`
          : daCycle1?.status === "Approved"
          ? "No corrections required — passed Cycle 1"
          : daCycle1?.status === "Needs Correction" && isLive
          ? "Revising plan with Workhorse & re-auditing..."
          : "Awaiting Cycle 1 review result",
      agentLabel: "Workhorse ⇄ Devil's Advocate",
      status:
        loopLogs.length > 0
          ? lastDa?.status === "Approved"
            ? "Completed"
            : isLive &&
              (orchestrationStatus === "Executing" ||
                orchestrationStatus === "Reviewing" ||
                orchestrationStatus === "Needs Correction")
            ? "Running"
            : "Needs Correction"
          : daCycle1?.status === "Approved"
          ? "Skipped"
          : daCycle1?.status === "Needs Correction" && isLive
          ? "Running"
          : "Waiting",
      timestamp: loopLogs[loopLogs.length - 1]?.timestamp,
      durationMs: loopLogs.reduce((acc, l) => acc + l.durationMs, 0) || undefined,
      description:
        loopLogs.length > 0
          ? "Devil's Advocate feedback returned to Workhorse; revised schedule, budget, and safety checks re-audited."
          : daCycle1?.status === "Approved"
          ? "Cycle 1 passed all verification checks without blocking issues."
          : "Triggered automatically whenever Critical or High issues are detected (max 3 cycles).",
      highlights: loopLogs.map(
        (l) => `Cycle ${l.cycle} (${l.agent}): ${l.headline}`
      ),
      details: loopLogs.length > 0 ? loopLogs : undefined,
    },
    {
      id: "stage-final",
      stepLabel: "5. FINAL APPROVAL",
      title:
        orchestrationStatus === "Approved"
          ? `Approved (${reviewCyclesCompleted}/${maxReviewCycles} cycle${reviewCyclesCompleted === 1 ? "" : "s"})`
          : orchestrationStatus === "Completed With Warnings"
          ? `NEEDS ATTENTION — Completed With Warnings (${unresolvedIssuesCount} open issue${unresolvedIssuesCount === 1 ? "" : "s"})`
          : orchestrationStatus === "Failed"
          ? "Orchestration Failed"
          : "Awaiting Final Review Gate",
      agentLabel: "Quality Gate",
      status:
        orchestrationStatus === "Approved"
          ? "Approved"
          : orchestrationStatus === "Completed With Warnings"
          ? "Needs Correction"
          : orchestrationStatus === "Failed"
          ? "Failed"
          : "Waiting",
      timestamp: lastDa?.timestamp,
      description:
        orchestrationStatus === "Approved"
          ? "Devil's Advocate confirmed zero Critical/High blockers remain. Ready for execution."
          : orchestrationStatus === "Completed With Warnings"
          ? `Maximum ${maxReviewCycles} review cycles reached with unresolved risks. Needs Attention before execution.`
          : orchestrationStatus === "Failed"
          ? "Execution terminated with an error."
          : "Final approval is granted only after Devil's Advocate passes the plan.",
      highlights:
        lastDa &&
        (orchestrationStatus === "Approved" ||
          orchestrationStatus === "Completed With Warnings")
          ? lastDa.highlights
          : [],
      details: lastDa?.rawPayload,
    },
  ];

  return stages;
}
