import {
  createChangeLogEntry,
  detectScheduleConflicts,
  enforceMonotonicTaskDeadlines,
  formatINR,
  normalizeAndCalculateBudget,
  reconcileEventPlan,
  runDeterministicAudit,
  sortScheduleChronologically,
} from "@/lib/calculations";
import { composeSafeSystemPrompt } from "@/lib/prompt-studio";
import {
  devilsAdvocateOutputSchema,
  mastermindOutputSchema,
  workhorseOutputSchema,
} from "@/lib/schemas";
import {
  AgentActivityEntry,
  DevilsAdvocateOutput,
  EngineMode,
  EventInput,
  EventPlanRecord,
  MastermindOutput,
  OrchestrationProgressEvent,
  OrchestrationStatus,
  PersistenceSource,
  ReviewIssue,
  WorkhorseOutput,
} from "@/types/event-plan";
import {
  PromptAgentId,
  PromptTestResult,
  RuntimeAgentPromptConfig,
  RuntimePromptBundle,
} from "@/types/prompt-studio";
import {
  generateDemoMastermind,
  generateDemoWorkhorseCycle1,
  reviseDemoWorkhorse,
  runDemoDevilsAdvocate,
} from "./demo-engine";
import {
  AgentAIError,
  callStructuredGeminiAgent,
  isLiveAiConfigured,
} from "./gemini-client";
import {
  buildDevilsAdvocatePrompt,
  buildMastermindPrompt,
  buildWorkhorsePrompt,
} from "./prompts";

const MAX_REVIEW_CYCLES = 3;

function mergeIssues(
  aiIssues: ReviewIssue[],
  deterministicIssues: ReviewIssue[]
): ReviewIssue[] {
  const merged: ReviewIssue[] = [...deterministicIssues];
  const existingTitles = new Set(
    deterministicIssues.map((i) => i.title.toLowerCase())
  );

  for (const issue of aiIssues) {
    const key = issue.title.toLowerCase();
    if (!existingTitles.has(key)) {
      merged.push(issue);
      existingTitles.add(key);
    }
  }

  const order = { Critical: 0, High: 1, Medium: 2, Low: 3 };
  return merged.sort((a, b) => order[a.severity] - order[b.severity]);
}

function createId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // RFC4122 v4 fallback so PostgreSQL uuid columns never reject generated IDs
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

async function pauseBriefly(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

function inferCorrectedSections(feedback?: DevilsAdvocateOutput): string[] {
  if (!feedback) return [];
  const cats = new Set<string>();
  for (const issue of feedback.issuesFound) {
    if (issue.category === "Schedule") cats.add("Event Schedule");
    else if (issue.category === "Budget" || issue.category === "Feasibility")
      cats.add("Budget & Emergency Reserve");
    else if (issue.category === "Checklist" || issue.category === "Safety")
      cats.add("Safety & Preparation Checklist");
    else cats.add("Logistics & Resources");
  }
  return Array.from(cats);
}

function describePromptConfig(config?: RuntimeAgentPromptConfig): string {
  if (!config) return "Default system prompt";
  return `Prompt v${config.versionNumber}${
    config.templateId ? ` (template: ${config.templateId})` : ""
  }`;
}

export async function runAgentTrioOrchestration(options: {
  input: EventInput;
  preferDemoMode?: boolean;
  persistenceSource: PersistenceSource;
  promptConfigs?: RuntimePromptBundle;
  onProgress?: (event: OrchestrationProgressEvent) => void;
}): Promise<EventPlanRecord> {
  const {
    input,
    preferDemoMode,
    persistenceSource,
    promptConfigs,
    onProgress,
  } = options;
  const todayIso = new Date().toISOString().slice(0, 10);
  const agentActivity: AgentActivityEntry[] = [];
  let stepCounter = 0;

  let mode: EngineMode = "demo-engine";
  let modeReason =
    "Demo Engine active: deterministic multi-agent collaboration using your live event parameters (configure GEMINI_API_KEY on the server for Live Gemini AI).";

  const hasApiKey = isLiveAiConfigured();
  if (hasApiKey && !preferDemoMode) {
    mode = "live-ai";
    modeReason =
      "Live Gemini AI (gemini-4-hydrogen) with Zod schema validation & deterministic audit guardrails.";
  } else if (preferDemoMode && hasApiKey) {
    mode = "demo-engine";
    modeReason = "User selected Deterministic Demo Engine mode.";
  }

  const emitStatus = (
    status: OrchestrationStatus,
    agent: AgentActivityEntry["agent"],
    cycle: number,
    message: string
  ) => {
    onProgress?.({
      type: "status",
      status,
      agent,
      cycle,
      maxCycles: MAX_REVIEW_CYCLES,
      message,
    });
  };

  const pushLog = (
    entry: Omit<AgentActivityEntry, "id" | "stepOrder" | "timestamp">
  ) => {
    stepCounter += 1;
    const full: AgentActivityEntry = {
      id: `log-${stepCounter}`,
      stepOrder: stepCounter,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    agentActivity.push(full);
    onProgress?.({ type: "agent_log", log: full });
    return full;
  };

  // =========================================================================
  // STEP 1: MASTERMIND — Planning & Task Allocation
  // =========================================================================
  const mmPromptConfig = promptConfigs?.mastermind;
  const mmSystemPrompt = composeSafeSystemPrompt("Mastermind", mmPromptConfig);

  emitStatus(
    "Planning",
    "Mastermind",
    0,
    "Mastermind is decomposing requirements, stages, task priorities, and dependencies..."
  );

  const mmStart = Date.now();
  let mastermind: MastermindOutput;
  let mmValidation: "Passed" | "Fallback" = "Passed";

  if (mode === "live-ai") {
    try {
      mastermind = await callStructuredGeminiAgent({
        agentName: "Mastermind",
        systemInstruction: mmSystemPrompt,
        prompt: buildMastermindPrompt(input, todayIso),
        schema: mastermindOutputSchema,
      });
    } catch (err) {
      mode = "fallback-demo";
      mmValidation = "Fallback";
      modeReason = `Fallback Demo Engine activated because Live AI failed during Mastermind (${
        err instanceof AgentAIError ? err.message : "Provider unavailable"
      }).`;
      mastermind = generateDemoMastermind(input, mmPromptConfig);
    }
  } else {
    await pauseBriefly(240);
    mastermind = generateDemoMastermind(input, mmPromptConfig);
  }

  mastermind = {
    ...mastermind,
    tasks: enforceMonotonicTaskDeadlines(
      mastermind.tasks,
      input.eventDate,
      todayIso
    ),
  };

  pushLog({
    agent: "Mastermind",
    cycle: 0,
    status: "Planning",
    durationMs: Date.now() - mmStart,
    headline: `Created ${mastermind.tasks.length} tasks across ${mastermind.preparationStages.length} preparation stages`,
    summary: `Decomposed "${mastermind.eventTitle}" into prioritized milestones for ${input.guestCount} guests within ${formatINR(input.totalBudgetInr)}.`,
    highlights: [
      `Config: ${describePromptConfig(mmPromptConfig)}`,
      `Objectives: ${mastermind.eventObjectives.length}`,
      `Critical tasks: ${mastermind.tasks.filter((t) => t.priority === "Critical").length}`,
      ...mastermind.planningAssumptions.slice(0, 1),
    ],
    validationStatus: mmValidation,
    handoffTo: "Workhorse (Cycle 1)",
    inputReceived: input,
    rawOutput: mastermind,
    rawPayload: mastermind,
  });

  // =========================================================================
  // STEP 2 & 3: WORKHORSE <-> DEVIL'S ADVOCATE CORRECTION LOOP (max 3 cycles)
  // =========================================================================
  const whPromptConfig = promptConfigs?.workhorse;
  const whSystemPrompt = composeSafeSystemPrompt("Workhorse", whPromptConfig);
  const daPromptConfig = promptConfigs?.devilsAdvocate;
  const daSystemPrompt = composeSafeSystemPrompt(
    "Devil's Advocate",
    daPromptConfig
  );

  let workhorse!: WorkhorseOutput;
  let lastReview!: DevilsAdvocateOutput;
  let finalStatus: OrchestrationStatus = "Failed";
  let cyclesCompleted = 0;

  for (let cycle = 1; cycle <= MAX_REVIEW_CYCLES; cycle++) {
    cyclesCompleted = cycle;
    const isRevision = cycle > 1;
    const priorFeedback = isRevision ? lastReview : undefined;

    emitStatus(
      "Executing",
      "Workhorse",
      cycle,
      isRevision
        ? `Workhorse is revising flagged sections (Cycle ${cycle}/${MAX_REVIEW_CYCLES})...`
        : "Workhorse is generating the event schedule, 9-category INR budget, and checklist..."
    );

    const whStart = Date.now();
    let whValidation: "Passed" | "Fallback" = "Passed";

    if (mode === "live-ai") {
      try {
        workhorse = await callStructuredGeminiAgent({
          agentName: "Workhorse",
          systemInstruction: whSystemPrompt,
          prompt: buildWorkhorsePrompt(
            input,
            mastermind,
            priorFeedback,
            isRevision ? workhorse : undefined
          ),
          schema: workhorseOutputSchema,
        });
      } catch (err) {
        mode = "fallback-demo";
        whValidation = "Fallback";
        modeReason = `Fallback Demo Engine activated during Workhorse Cycle ${cycle} (${
          err instanceof AgentAIError ? err.message : "Provider unavailable"
        }).`;
        workhorse = isRevision
          ? reviseDemoWorkhorse(
              input,
              mastermind,
              workhorse,
              lastReview,
              whPromptConfig
            )
          : generateDemoWorkhorseCycle1(input, mastermind, whPromptConfig);
      }
    } else {
      await pauseBriefly(260);
      workhorse = isRevision
        ? reviseDemoWorkhorse(
            input,
            mastermind,
            workhorse,
            lastReview,
            whPromptConfig
          )
        : generateDemoWorkhorseCycle1(input, mastermind, whPromptConfig);
    }

    workhorse = {
      ...workhorse,
      schedule: sortScheduleChronologically(workhorse.schedule),
    };
    const normalizedBudget = normalizeAndCalculateBudget(
      workhorse.budget,
      input.totalBudgetInr,
      input.guestCount
    );
    const scheduleConflicts = detectScheduleConflicts(workhorse.schedule);
    const correctedSections = isRevision
      ? inferCorrectedSections(priorFeedback)
      : [];

    pushLog({
      agent: "Workhorse",
      cycle,
      status: "Executing",
      durationMs: Date.now() - whStart,
      headline: isRevision
        ? `Revised plan on Cycle ${cycle} addressing ${priorFeedback?.issuesFound.length ?? 0} flagged item(s)`
        : `Generated ${workhorse.schedule.length} schedule blocks, 9 budget categories & ${workhorse.checklist.length} checklist items`,
      summary: `Category allocations: ${formatINR(normalizedBudget.summary.totalAllocated)} / ${formatINR(input.totalBudgetInr)}. Projected spend: ${formatINR(normalizedBudget.summary.totalEstimatedExpense)}.`,
      highlights: [
        `Config: ${describePromptConfig(whPromptConfig)}`,
        `Schedule items: ${workhorse.schedule.length} (${scheduleConflicts.length} overlap/range issue(s) detected by app validator)`,
        `Checklist items: ${workhorse.checklist.length}`,
        `Remaining projected funds: ${formatINR(normalizedBudget.summary.remainingBudget)}`,
      ],
      validationStatus: whValidation,
      handoffTo: `Devil's Advocate (Cycle ${cycle})`,
      sectionsCorrected: correctedSections,
      inputReceived: isRevision
        ? {
            mastermindTitle: mastermind.eventTitle,
            feedbackReceivedFromCycle: cycle - 1,
            issuesToResolve:
              priorFeedback?.issuesFound.map((i) => `[${i.severity}] ${i.title}`) ??
              [],
          }
        : {
            mastermindTitle: mastermind.eventTitle,
            tasksAssigned: mastermind.tasks.length,
            stages: mastermind.preparationStages.length,
          },
      rawOutput: workhorse,
      rawPayload: {
        budgetSummary: normalizedBudget.summary,
        scheduleConflicts,
        executionNotes: workhorse.executionNotes,
      },
    });

    // DEVIL'S ADVOCATE AUDIT
    emitStatus(
      "Reviewing",
      "Devil's Advocate",
      cycle,
      `Devil's Advocate is auditing budget math, overlaps, dependencies & safety (Cycle ${cycle}/${MAX_REVIEW_CYCLES})...`
    );

    const daStart = Date.now();
    let daValidation: "Passed" | "Fallback" = "Passed";
    const deterministicIssues = runDeterministicAudit(
      input,
      mastermind,
      workhorse,
      normalizedBudget.summary,
      scheduleConflicts
    );

    if (mode === "live-ai") {
      try {
        const aiReview = await callStructuredGeminiAgent({
          agentName: "Devil's Advocate",
          systemInstruction: daSystemPrompt,
          prompt: buildDevilsAdvocatePrompt(
            input,
            mastermind,
            workhorse,
            cycle,
            todayIso
          ),
          schema: devilsAdvocateOutputSchema,
        });

        const mergedIssues = mergeIssues(
          aiReview.issuesFound,
          deterministicIssues
        );
        const hasBlocking = mergedIssues.some(
          (i) => i.severity === "Critical" || i.severity === "High"
        );
        lastReview = {
          ...aiReview,
          issuesFound: mergedIssues,
          approvalStatus: hasBlocking ? "Needs Correction" : "Approved",
          tasksToRegenerate: Array.from(
            new Set([
              ...aiReview.tasksToRegenerate,
              ...deterministicIssues.flatMap((d) => d.affectedTasks),
            ])
          ),
        };
      } catch (err) {
        mode = "fallback-demo";
        daValidation = "Fallback";
        modeReason = `Fallback Demo Engine activated during Devil's Advocate Cycle ${cycle} (${
          err instanceof AgentAIError ? err.message : "Provider unavailable"
        }).`;
        lastReview = runDemoDevilsAdvocate(
          input,
          mastermind,
          workhorse,
          cycle,
          daPromptConfig
        );
      }
    } else {
      await pauseBriefly(240);
      lastReview = runDemoDevilsAdvocate(
        input,
        mastermind,
        workhorse,
        cycle,
        daPromptConfig
      );
    }

    const blockingCount = lastReview.issuesFound.filter(
      (i) => i.severity === "Critical" || i.severity === "High"
    ).length;
    const reviewFeedbackList = lastReview.issuesFound.map(
      (i) => `[${i.severity}] ${i.title}: ${i.suggestedSolution}`
    );

    if (lastReview.approvalStatus === "Approved" && blockingCount === 0) {
      finalStatus = "Approved";
      pushLog({
        agent: "Devil's Advocate",
        cycle,
        status: "Approved",
        durationMs: Date.now() - daStart,
        headline: `Approved on Cycle ${cycle} — zero Critical/High risks remaining`,
        summary: lastReview.summary,
        highlights: [
          `Config: ${describePromptConfig(daPromptConfig)}`,
          ...lastReview.strengths.slice(0, 2),
          ...(lastReview.issuesFound.length > 0
            ? [
                `${lastReview.issuesFound.length} non-blocking advisory note(s) logged in Risk Analysis.`,
              ]
            : ["Zero open risks remaining."]),
        ],
        validationStatus: daValidation,
        handoffTo: "Final Verified Dashboard",
        reviewFeedback: reviewFeedbackList,
        inputReceived: {
          cycle,
          scheduleBlocksReviewed: workhorse.schedule.length,
          budgetAllocated: normalizedBudget.summary.totalAllocated,
          checklistItemsReviewed: workhorse.checklist.length,
        },
        rawOutput: lastReview,
        rawPayload: lastReview,
      });
      break;
    }

    const reachedLimit = cycle === MAX_REVIEW_CYCLES;
    const reviewStepStatus: OrchestrationStatus = reachedLimit
      ? "Completed With Warnings"
      : "Needs Correction";

    pushLog({
      agent: "Devil's Advocate",
      cycle,
      status: reviewStepStatus,
      durationMs: Date.now() - daStart,
      headline: reachedLimit
        ? `Review limit (${MAX_REVIEW_CYCLES} cycles) reached with ${blockingCount} unresolved blocker(s)`
        : `Flagged ${lastReview.issuesFound.length} issue(s) (${blockingCount} Critical/High) — returning to Workhorse`,
      summary: lastReview.summary,
      highlights: [
        `Config: ${describePromptConfig(daPromptConfig)}`,
        ...lastReview.issuesFound
          .slice(0, 3)
          .map((i) => `[${i.severity}] ${i.title}`),
      ],
      validationStatus: daValidation,
      handoffTo: reachedLimit
        ? "Dashboard (Needs Attention)"
        : `Workhorse (Correction Cycle ${cycle + 1})`,
      reviewFeedback: reviewFeedbackList,
      inputReceived: {
        cycle,
        scheduleBlocksReviewed: workhorse.schedule.length,
        budgetAllocated: normalizedBudget.summary.totalAllocated,
        checklistItemsReviewed: workhorse.checklist.length,
      },
      rawOutput: lastReview,
      rawPayload: lastReview,
    });

    if (reachedLimit) {
      finalStatus = "Completed With Warnings";
      lastReview = {
        ...lastReview,
        issuesFound: lastReview.issuesFound.map((issue) => ({
          ...issue,
          status:
            issue.severity === "Critical" || issue.severity === "High"
              ? "Unresolved"
              : issue.status,
        })),
      };
      break;
    }

    emitStatus(
      "Needs Correction",
      "Devil's Advocate",
      cycle,
      `Devil's Advocate returned ${blockingCount} Critical/High issue(s) to Workhorse for correction...`
    );
  }

  // Final authoritative application-code computation
  const defaultTz = "Asia/Kolkata";
  const finalSchedule = sortScheduleChronologically(
    workhorse.schedule.map((s) => ({
      ...s,
      timezone: s.timezone || defaultTz,
      source: s.source || "Workhorse",
    }))
  );
  const finalConflicts = detectScheduleConflicts(finalSchedule);
  const finalBudget = normalizeAndCalculateBudget(
    workhorse.budget,
    input.totalBudgetInr,
    input.guestCount
  );

  // Guard: never report Approved if deterministic blockers still exist!
  if (
    finalStatus === "Approved" &&
    (finalBudget.summary.isAllocatedOverBudget ||
      finalBudget.summary.isExpenseOverBudget ||
      finalConflicts.length > 0)
  ) {
    finalStatus = "Completed With Warnings";
  }

  const initialChangeHistory = [...agentActivity].reverse().map((a) => ({
    id: `chg-init-${a.stepOrder}`,
    timestamp: a.timestamp,
    actor: a.agent,
    section:
      a.agent === "Mastermind"
        ? ("Tasks" as const)
        : a.agent === "Devil's Advocate"
        ? ("Risks" as const)
        : ("Plan" as const),
    action: a.headline,
    updatedValue: a.status,
  }));

  const nowIso = new Date().toISOString();
  const plan: EventPlanRecord = {
    id: createId(),
    createdAt: nowIso,
    updatedAt: nowIso,
    timezone: defaultTz,
    mode,
    modeReason,
    persistenceSource,
    orchestrationStatus: finalStatus,
    reviewCyclesCompleted: cyclesCompleted,
    maxReviewCycles: MAX_REVIEW_CYCLES,
    input,
    eventName: workhorse.eventName || mastermind.eventTitle,
    mastermind,
    schedule: finalSchedule,
    scheduleConflicts: finalConflicts,
    budget: finalBudget.categories,
    budgetSummary: finalBudget.summary,
    checklist: workhorse.checklist,
    risks: lastReview.issuesFound,
    resources: workhorse.resourceRequirements,
    executionNotes: workhorse.executionNotes,
    agentActivity,
    changeHistory: initialChangeHistory,
  };

  emitStatus(
    finalStatus,
    "System",
    cyclesCompleted,
    finalStatus === "Approved"
      ? "All three agents completed collaboration and approved the final plan."
      : "Completed with transparent warnings — review flagged risks in the dashboard."
  );

  return plan;
}

/**
 * Isolated single-agent test execution (Feature 14 Section 6).
 * Never mutates saved event data or runs the full orchestration loop.
 */
export async function testSingleAgentPrompt(options: {
  agent: PromptAgentId;
  promptConfig: RuntimeAgentPromptConfig;
  input: EventInput;
  existingPlan?: EventPlanRecord;
  preferDemoMode?: boolean;
}): Promise<PromptTestResult> {
  const { agent, promptConfig, input, existingPlan, preferDemoMode } = options;
  const todayIso = new Date().toISOString().slice(0, 10);
  const start = Date.now();
  const systemPrompt = composeSafeSystemPrompt(agent, promptConfig);

  let mode: EngineMode =
    isLiveAiConfigured() && !preferDemoMode ? "live-ai" : "demo-engine";
  let modeReason =
    mode === "live-ai"
      ? "Live Gemini AI isolated agent test with Zod validation."
      : "Deterministic Demo Engine isolated agent test (no server API key or demo selected).";

  try {
    if (agent === "Mastermind") {
      let output: MastermindOutput;
      if (mode === "live-ai") {
        try {
          output = await callStructuredGeminiAgent({
            agentName: "Mastermind (Test)",
            systemInstruction: systemPrompt,
            prompt: buildMastermindPrompt(input, todayIso),
            schema: mastermindOutputSchema,
          });
        } catch (err) {
          mode = "fallback-demo";
          modeReason = `Fallback Demo Engine (${err instanceof Error ? err.message : "AI error"})`;
          output = generateDemoMastermind(input, promptConfig);
        }
      } else {
        await pauseBriefly(180);
        output = generateDemoMastermind(input, promptConfig);
      }
      output = {
        ...output,
        tasks: enforceMonotonicTaskDeadlines(
          output.tasks,
          input.eventDate,
          todayIso
        ),
      };
      const parsed = mastermindOutputSchema.safeParse(output);
      return {
        agent,
        mode,
        modeReason,
        executionStatus: parsed.success ? "Passed" : "Failed",
        validationResult: {
          valid: parsed.success,
          message: parsed.success
            ? `Validated ${output.tasks.length} tasks and ${output.preparationStages.length} stages against mastermindOutputSchema.`
            : "Failed mastermindOutputSchema validation.",
        },
        durationMs: Date.now() - start,
        testInput: input,
        agentOutput: output,
        systemPromptPreview: systemPrompt,
      };
    }

    const baseMastermind =
      existingPlan?.mastermind ?? generateDemoMastermind(input);

    if (agent === "Workhorse") {
      let output: WorkhorseOutput;
      if (mode === "live-ai") {
        try {
          output = await callStructuredGeminiAgent({
            agentName: "Workhorse (Test)",
            systemInstruction: systemPrompt,
            prompt: buildWorkhorsePrompt(input, baseMastermind),
            schema: workhorseOutputSchema,
          });
        } catch (err) {
          mode = "fallback-demo";
          modeReason = `Fallback Demo Engine (${err instanceof Error ? err.message : "AI error"})`;
          output = reviseDemoWorkhorse(
            input,
            baseMastermind,
            generateDemoWorkhorseCycle1(input, baseMastermind, promptConfig),
            {
              approvalStatus: "Needs Correction",
              summary: "Isolated Workhorse test",
              issuesFound: [],
              tasksToRegenerate: [],
              strengths: [],
            },
            promptConfig
          );
        }
      } else {
        await pauseBriefly(180);
        const draft = generateDemoWorkhorseCycle1(
          input,
          baseMastermind,
          promptConfig
        );
        output = reviseDemoWorkhorse(
          input,
          baseMastermind,
          draft,
          {
            approvalStatus: "Needs Correction",
            summary: "Isolated Workhorse test",
            issuesFound: [],
            tasksToRegenerate: [],
            strengths: [],
          },
          promptConfig
        );
      }

      const parsed = workhorseOutputSchema.safeParse(output);
      return {
        agent,
        mode,
        modeReason,
        executionStatus: parsed.success ? "Passed" : "Failed",
        validationResult: {
          valid: parsed.success,
          message: parsed.success
            ? `Validated ${output.schedule.length} schedule blocks, ${output.budget.length} categories, and ${output.checklist.length} checklist tasks.`
            : "Failed workhorseOutputSchema validation.",
        },
        durationMs: Date.now() - start,
        testInput: { eventInput: input, mastermindTitle: baseMastermind.eventTitle },
        agentOutput: output,
        systemPromptPreview: systemPrompt,
      };
    }

    // Devil's Advocate isolated test
    const candidateWorkhorse: WorkhorseOutput = existingPlan
      ? {
          eventName: existingPlan.eventName,
          schedule: existingPlan.schedule,
          budget: existingPlan.budget,
          checklist: existingPlan.checklist,
          resourceRequirements: existingPlan.resources,
          executionNotes: existingPlan.executionNotes,
        }
      : generateDemoWorkhorseCycle1(input, baseMastermind);

    const normalizedBudget = normalizeAndCalculateBudget(
      candidateWorkhorse.budget,
      input.totalBudgetInr,
      input.guestCount
    );
    const conflicts = detectScheduleConflicts(candidateWorkhorse.schedule);
    const deterministicIssues = runDeterministicAudit(
      input,
      baseMastermind,
      candidateWorkhorse,
      normalizedBudget.summary,
      conflicts
    );

    let daOutput: DevilsAdvocateOutput;
    if (mode === "live-ai") {
      try {
        const aiOut = await callStructuredGeminiAgent({
          agentName: "Devil's Advocate (Test)",
          systemInstruction: systemPrompt,
          prompt: buildDevilsAdvocatePrompt(
            input,
            baseMastermind,
            candidateWorkhorse,
            1,
            todayIso
          ),
          schema: devilsAdvocateOutputSchema,
        });
        const merged = mergeIssues(aiOut.issuesFound, deterministicIssues);
        const hasBlocking = merged.some(
          (i) => i.severity === "Critical" || i.severity === "High"
        );
        daOutput = {
          ...aiOut,
          issuesFound: merged,
          approvalStatus: hasBlocking ? "Needs Correction" : "Approved",
        };
      } catch (err) {
        mode = "fallback-demo";
        modeReason = `Fallback Demo Engine (${err instanceof Error ? err.message : "AI error"})`;
        daOutput = runDemoDevilsAdvocate(
          input,
          baseMastermind,
          candidateWorkhorse,
          1,
          promptConfig
        );
      }
    } else {
      await pauseBriefly(180);
      daOutput = runDemoDevilsAdvocate(
        input,
        baseMastermind,
        candidateWorkhorse,
        1,
        promptConfig
      );
    }

    return {
      agent,
      mode,
      modeReason,
      executionStatus:
        daOutput.approvalStatus === "Approved" ? "Passed" : "Needs Correction",
      validationResult: {
        valid: true,
        message: `Audited ${candidateWorkhorse.schedule.length} slots & ${formatINR(normalizedBudget.summary.totalAllocated)} budget; deterministic security guardrails enforced.`,
      },
      durationMs: Date.now() - start,
      testInput: {
        eventName: candidateWorkhorse.eventName,
        scheduleSlots: candidateWorkhorse.schedule.length,
        budgetAllocated: normalizedBudget.summary.totalAllocated,
      },
      agentOutput: daOutput,
      systemPromptPreview: systemPrompt,
    };
  } catch (err) {
    return {
      agent,
      mode,
      modeReason,
      executionStatus: "Failed",
      validationResult: {
        valid: false,
        message: err instanceof Error ? err.message : "Test execution failed.",
      },
      durationMs: Date.now() - start,
      testInput: input,
      agentOutput: null,
      systemPromptPreview: systemPrompt,
      error: err instanceof Error ? err.message : "Unknown error",
    };
  }
}

/**
 * Reruns ONE selected agent on a cloned candidate copy of the current plan (Section 11).
 * Never mutates the active plan; returns the candidate EventPlanRecord for diff comparison.
 */
export async function rerunSingleAgentOnPlan(options: {
  currentPlan: EventPlanRecord;
  agent: PromptAgentId;
  promptConfig: RuntimeAgentPromptConfig;
  preferDemoMode?: boolean;
}): Promise<EventPlanRecord> {
  const { currentPlan, agent, promptConfig, preferDemoMode } = options;
  const todayIso = new Date().toISOString().slice(0, 10);
  const start = Date.now();
  const systemPrompt = composeSafeSystemPrompt(agent, promptConfig);
  const useLive = isLiveAiConfigured() && !preferDemoMode;

  let nextMastermind = currentPlan.mastermind;
  let nextWorkhorse: WorkhorseOutput = {
    eventName: currentPlan.eventName,
    schedule: currentPlan.schedule,
    budget: currentPlan.budget,
    checklist: currentPlan.checklist,
    resourceRequirements: currentPlan.resources,
    executionNotes: currentPlan.executionNotes,
  };
  let validationStatus: "Passed" | "Fallback" = "Passed";

  if (agent === "Mastermind") {
    if (useLive) {
      try {
        nextMastermind = await callStructuredGeminiAgent({
          agentName: "Mastermind (Rerun)",
          systemInstruction: systemPrompt,
          prompt: buildMastermindPrompt(currentPlan.input, todayIso),
          schema: mastermindOutputSchema,
        });
      } catch {
        validationStatus = "Fallback";
        nextMastermind = generateDemoMastermind(currentPlan.input, promptConfig);
      }
    } else {
      nextMastermind = generateDemoMastermind(currentPlan.input, promptConfig);
    }
    nextMastermind = {
      ...nextMastermind,
      tasks: enforceMonotonicTaskDeadlines(
        nextMastermind.tasks,
        currentPlan.input.eventDate,
        todayIso
      ),
    };
  } else if (agent === "Workhorse") {
    if (useLive) {
      try {
        nextWorkhorse = await callStructuredGeminiAgent({
          agentName: "Workhorse (Rerun)",
          systemInstruction: systemPrompt,
          prompt: buildWorkhorsePrompt(currentPlan.input, nextMastermind),
          schema: workhorseOutputSchema,
        });
      } catch {
        validationStatus = "Fallback";
        const draft = generateDemoWorkhorseCycle1(
          currentPlan.input,
          nextMastermind,
          promptConfig
        );
        nextWorkhorse = reviseDemoWorkhorse(
          currentPlan.input,
          nextMastermind,
          draft,
          {
            approvalStatus: "Needs Correction",
            summary: "Workhorse rerun",
            issuesFound: currentPlan.risks,
            tasksToRegenerate: [],
            strengths: [],
          },
          promptConfig
        );
      }
    } else {
      const draft = generateDemoWorkhorseCycle1(
        currentPlan.input,
        nextMastermind,
        promptConfig
      );
      nextWorkhorse = reviseDemoWorkhorse(
        currentPlan.input,
        nextMastermind,
        draft,
        {
          approvalStatus: "Needs Correction",
          summary: "Workhorse rerun",
          issuesFound: currentPlan.risks,
          tasksToRegenerate: [],
          strengths: [],
        },
        promptConfig
      );
    }
  }

  // Always run mandatory Devil's Advocate & deterministic verification before returning candidate!
  const sortedSchedule = sortScheduleChronologically(nextWorkhorse.schedule);
  const conflicts = detectScheduleConflicts(sortedSchedule);
  const budgetCalc = normalizeAndCalculateBudget(
    nextWorkhorse.budget,
    currentPlan.input.totalBudgetInr,
    currentPlan.input.guestCount
  );
  const deterministicIssues = runDeterministicAudit(
    currentPlan.input,
    nextMastermind,
    nextWorkhorse,
    budgetCalc.summary,
    conflicts
  );

  let daReview: DevilsAdvocateOutput;
  if (agent === "Devil's Advocate" && useLive) {
    try {
      const aiReview = await callStructuredGeminiAgent({
        agentName: "Devil's Advocate (Rerun)",
        systemInstruction: systemPrompt,
        prompt: buildDevilsAdvocatePrompt(
          currentPlan.input,
          nextMastermind,
          nextWorkhorse,
          1,
          todayIso
        ),
        schema: devilsAdvocateOutputSchema,
      });
      const merged = mergeIssues(aiReview.issuesFound, deterministicIssues);
      const hasBlocking = merged.some(
        (i) => i.severity === "Critical" || i.severity === "High"
      );
      daReview = {
        ...aiReview,
        issuesFound: merged,
        approvalStatus: hasBlocking ? "Needs Correction" : "Approved",
      };
    } catch {
      validationStatus = "Fallback";
      daReview = runDemoDevilsAdvocate(
        currentPlan.input,
        nextMastermind,
        nextWorkhorse,
        1,
        promptConfig
      );
    }
  } else {
    daReview = runDemoDevilsAdvocate(
      currentPlan.input,
      nextMastermind,
      nextWorkhorse,
      1,
      agent === "Devil's Advocate" ? promptConfig : undefined
    );
  }

  const hasBlocking = daReview.issuesFound.some(
    (i) => i.severity === "Critical" || i.severity === "High"
  );
  const nextStatus: OrchestrationStatus = hasBlocking
    ? "Completed With Warnings"
    : "Approved";

  const newStepOrder = currentPlan.agentActivity.length + 1;
  const rerunLog: AgentActivityEntry = {
    id: `log-rerun-${Date.now()}`,
    stepOrder: newStepOrder,
    agent,
    cycle: currentPlan.reviewCyclesCompleted,
    status: nextStatus === "Approved" && agent === "Devil's Advocate" ? "Approved" : "Executing",
    timestamp: new Date().toISOString(),
    durationMs: Date.now() - start,
    headline: `Reran ${agent} with ${describePromptConfig(promptConfig)}`,
    summary: `Re-evaluated ${agent} and verified plan gate (${nextStatus}).`,
    highlights: [
      `Config: ${describePromptConfig(promptConfig)}`,
      `Verification status: ${nextStatus}`,
    ],
    validationStatus,
    handoffTo: "Comparison Preview",
    rawOutput:
      agent === "Mastermind"
        ? nextMastermind
        : agent === "Workhorse"
        ? nextWorkhorse
        : daReview,
    rawPayload:
      agent === "Mastermind"
        ? nextMastermind
        : agent === "Workhorse"
        ? nextWorkhorse
        : daReview,
  };

  const changeEntry = createChangeLogEntry({
    actor: agent,
    section: "Regeneration",
    action: `Reran ${agent} using ${describePromptConfig(promptConfig)}`,
    previousValue: currentPlan.orchestrationStatus,
    updatedValue: nextStatus,
  });

  return reconcileEventPlan({
    ...currentPlan,
    updatedAt: new Date().toISOString(),
    orchestrationStatus: nextStatus,
    mastermind: nextMastermind,
    schedule: sortedSchedule,
    scheduleConflicts: conflicts,
    budget: budgetCalc.categories,
    budgetSummary: budgetCalc.summary,
    checklist: nextWorkhorse.checklist,
    risks: daReview.issuesFound,
    resources: nextWorkhorse.resourceRequirements,
    executionNotes: nextWorkhorse.executionNotes,
    agentActivity: [...currentPlan.agentActivity, rerunLog],
    changeHistory: [changeEntry, ...(currentPlan.changeHistory ?? [])].slice(
      0,
      60
    ),
  });
}
