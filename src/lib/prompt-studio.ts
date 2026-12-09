import { z } from "zod";
import {
  DEVILS_ADVOCATE_SYSTEM_INSTRUCTION,
  MASTERMIND_SYSTEM_INSTRUCTION,
  WORKHORSE_SYSTEM_INSTRUCTION,
} from "@/lib/agents/prompts";
import {
  AgentPromptState,
  AgentSimpleConfig,
  DevilsAdvocateSimpleConfig,
  EventPromptBundle,
  MastermindSimpleConfig,
  PromptAgentId,
  PromptTemplateDefinition,
  PromptVersionRecord,
  RuntimeAgentPromptConfig,
  RuntimePromptBundle,
  WorkhorseSimpleConfig,
} from "@/types/prompt-studio";

export const MIN_PROMPT_LENGTH = 20;
export const MAX_PROMPT_LENGTH = 8000;
export const MAX_CUSTOM_INSTRUCTIONS_LENGTH = 2000;

export const MASTERMIND_FOCUS_OPTIONS = [
  "Event requirement analysis",
  "Task decomposition",
  "Task dependencies",
  "Priority assignment",
  "Deadline planning",
  "Planning assumptions",
  "Milestone creation",
] as const;

export const WORKHORSE_FOCUS_OPTIONS = [
  "Schedule generation",
  "Budget breakdown",
  "Expense item generation",
  "Resource planning",
  "Checklist generation",
  "Execution planning",
  "Operational requirements",
] as const;

export const DEVILS_ADVOCATE_FOCUS_OPTIONS = [
  "Budget verification",
  "Schedule conflict detection",
  "Missing task detection",
  "Risk identification",
  "Assumption verification",
  "Correction requests",
  "Final review decisions",
] as const;

export const DEFAULT_MASTERMIND_SIMPLE: MastermindSimpleConfig = {
  planningStyle: "Balanced",
  taskDetail: "Detailed",
  priorityApproach: "Balanced",
  focusAreas: [...MASTERMIND_FOCUS_OPTIONS],
};

export const DEFAULT_WORKHORSE_SIMPLE: WorkhorseSimpleConfig = {
  budgetApproach: "Balanced",
  scheduleDetail: "Detailed",
  resourcePlanning: "Comprehensive",
  focusAreas: [...WORKHORSE_FOCUS_OPTIONS],
};

export const DEFAULT_DEVILS_ADVOCATE_SIMPLE: DevilsAdvocateSimpleConfig = {
  reviewStrictness: "Standard",
  riskAssessment: "Comprehensive",
  budgetVerification: "Strict",
  focusAreas: [...DEVILS_ADVOCATE_FOCUS_OPTIONS],
};

export function getDefaultPromptContent(agent: PromptAgentId): string {
  switch (agent) {
    case "Mastermind":
      return MASTERMIND_SYSTEM_INSTRUCTION;
    case "Workhorse":
      return WORKHORSE_SYSTEM_INSTRUCTION;
    case "Devil's Advocate":
      return DEVILS_ADVOCATE_SYSTEM_INSTRUCTION;
  }
}

export function getDefaultSimpleConfig(agent: PromptAgentId): AgentSimpleConfig {
  switch (agent) {
    case "Mastermind":
      return { ...DEFAULT_MASTERMIND_SIMPLE, focusAreas: [...DEFAULT_MASTERMIND_SIMPLE.focusAreas] };
    case "Workhorse":
      return { ...DEFAULT_WORKHORSE_SIMPLE, focusAreas: [...DEFAULT_WORKHORSE_SIMPLE.focusAreas] };
    case "Devil's Advocate":
      return {
        ...DEFAULT_DEVILS_ADVOCATE_SIMPLE,
        focusAreas: [...DEFAULT_DEVILS_ADVOCATE_SIMPLE.focusAreas],
      };
  }
}

export const PROMPT_TEMPLATES: PromptTemplateDefinition[] = [
  {
    id: "college-festivals",
    name: "College Festivals",
    description:
      "Tuned for high student footfall, multi-stage soundchecks, sponsor booths, QR wristbands, and strict student-council INR caps.",
    mastermind: {
      simpleConfig: {
        planningStyle: "Detailed",
        taskDetail: "Detailed",
        priorityApproach: "Deadline-focused",
        focusAreas: [...MASTERMIND_FOCUS_OPTIONS],
      },
      promptContent: `${MASTERMIND_SYSTEM_INSTRUCTION}\n\nDomain Specialization (College Festivals): Prioritize campus permissions, stage rigging lead times, sponsor deliverable milestones, volunteer squad allocation, and parallel track dependencies.`,
      customInstructions:
        "Break student-committee operations into stage crew, registration desk, hospitality, and security tracks.",
    },
    workhorse: {
      simpleConfig: {
        budgetApproach: "Cost-conscious",
        scheduleDetail: "Detailed",
        resourcePlanning: "Comprehensive",
        focusAreas: [...WORKHORSE_FOCUS_OPTIONS],
      },
      promptContent: `${WORKHORSE_SYSTEM_INSTRUCTION}\n\nDomain Specialization (College Festivals): Build transition buffers between prelims and pro-show, include DG power backup, wristbands, and staggered student meal counters.`,
      customInstructions:
        "Protect at least 6% Emergency reserve and keep food counters affordable per student.",
    },
    devilsAdvocate: {
      simpleConfig: {
        reviewStrictness: "Strict",
        riskAssessment: "Comprehensive",
        budgetVerification: "Strict",
        focusAreas: [...DEVILS_ADVOCATE_FOCUS_OPTIONS],
      },
      promptContent: `${DEVILS_ADVOCATE_SYSTEM_INSTRUCTION}\n\nDomain Specialization (College Festivals): Scrutinize crowd safety marshals, first-aid staging, soundcheck overlaps, and campus noise curfew compliance.`,
      customInstructions:
        "Flag missing pre-doors soundcheck or crowd-control tasks as High/Critical.",
    },
  },
  {
    id: "weddings",
    name: "Weddings",
    description:
      "Focused on ceremony rituals, family hospitality, floral/decor vendor milestones, elder seating, and meal-service pacing.",
    mastermind: {
      simpleConfig: {
        planningStyle: "Detailed",
        taskDetail: "Detailed",
        priorityApproach: "Balanced",
        focusAreas: [...MASTERMIND_FOCUS_OPTIONS],
      },
      promptContent: `${MASTERMIND_SYSTEM_INSTRUCTION}\n\nDomain Specialization (Weddings): Sequence venue/mandap lock, catering tastings, photography shot lists, family transport, and ritual coordination dependencies.`,
      customInstructions:
        "Include dedicated family elder hospitality and secure gift-ledger milestones.",
    },
    workhorse: {
      simpleConfig: {
        budgetApproach: "Quality-focused",
        scheduleDetail: "Detailed",
        resourcePlanning: "Comprehensive",
        focusAreas: [...WORKHORSE_FOCUS_OPTIONS],
      },
      promptContent: `${WORKHORSE_SYSTEM_INSTRUCTION}\n\nDomain Specialization (Weddings): Prioritize catering quality and floral decor while preserving contingency funds for last-minute guest additions.`,
      customInstructions:
        "Schedule buffer windows between rituals, family portraits, and dinner buffet opening.",
    },
    devilsAdvocate: {
      simpleConfig: {
        reviewStrictness: "Strict",
        riskAssessment: "Comprehensive",
        budgetVerification: "Strict",
        focusAreas: [...DEVILS_ADVOCATE_FOCUS_OPTIONS],
      },
      promptContent: `${DEVILS_ADVOCATE_SYSTEM_INSTRUCTION}\n\nDomain Specialization (Weddings): Audit per-guest feast realism, silent DG lighting backup, elder accessibility, and weather backup for outdoor lawns.`,
      customInstructions:
        "Never allow underfunded per-plate catering budgets to pass silently.",
    },
  },
  {
    id: "corporate-events",
    name: "Corporate Events",
    description:
      "Built for conferences, executive summits, badge printing, speaker tech rehearsals, and broadcast-grade AV reliability.",
    mastermind: {
      simpleConfig: {
        planningStyle: "Detailed",
        taskDetail: "Detailed",
        priorityApproach: "Deadline-focused",
        focusAreas: [...MASTERMIND_FOCUS_OPTIONS],
      },
      promptContent: `${MASTERMIND_SYSTEM_INSTRUCTION}\n\nDomain Specialization (Corporate Events): Emphasize executive speaker onboarding, sponsor booth logistics, badge/QR check-in readiness, and strict SLA deadlines.`,
      customInstructions:
        "Ensure speaker slide-deck lock and tech rehearsal precede doors open.",
    },
    workhorse: {
      simpleConfig: {
        budgetApproach: "Quality-focused",
        scheduleDetail: "Detailed",
        resourcePlanning: "Comprehensive",
        focusAreas: [...WORKHORSE_FOCUS_OPTIONS],
      },
      promptContent: `${WORKHORSE_SYSTEM_INSTRUCTION}\n\nDomain Specialization (Corporate Events): Allocate strong AV/technology production lines, hot-swap backup laptops, confidence monitors, and crisp networking breaks.`,
      customInstructions:
        "Include morning badge pickup and executive lunch networking buffers.",
    },
    devilsAdvocate: {
      simpleConfig: {
        reviewStrictness: "Very Strict",
        riskAssessment: "Comprehensive",
        budgetVerification: "Strict",
        focusAreas: [...DEVILS_ADVOCATE_FOCUS_OPTIONS],
      },
      promptContent: `${DEVILS_ADVOCATE_SYSTEM_INSTRUCTION}\n\nDomain Specialization (Corporate Events): Enforce zero speaker transition overlap, explicit AV redundancy, and strict corporate budget cap compliance.`,
      customInstructions:
        "Reject any schedule lacking a pre-event AV tech rehearsal.",
    },
  },
  {
    id: "technical-workshops",
    name: "Technical Workshops",
    description:
      "Designed for hands-on labs, Wi-Fi load testing, table power strips, mentor ratios, and crisp sprint pacing.",
    mastermind: {
      simpleConfig: {
        planningStyle: "Balanced",
        taskDetail: "Detailed",
        priorityApproach: "Deadline-focused",
        focusAreas: [...MASTERMIND_FOCUS_OPTIONS],
      },
      promptContent: `${MASTERMIND_SYSTEM_INSTRUCTION}\n\nDomain Specialization (Technical Workshops): Sequence curriculum materials, lab environment prerequisites, Wi-Fi load checks, and mentor onboarding.`,
      customInstructions:
        "Include participant pre-work instructions 1 week prior to workshop.",
    },
    workhorse: {
      simpleConfig: {
        budgetApproach: "Balanced",
        scheduleDetail: "Detailed",
        resourcePlanning: "Comprehensive",
        focusAreas: [...WORKHORSE_FOCUS_OPTIONS],
      },
      promptContent: `${WORKHORSE_SYSTEM_INSTRUCTION}\n\nDomain Specialization (Technical Workshops): Balance venue + high-speed connectivity + power extension boards + working lunch without inflating decor overhead.`,
      customInstructions:
        "Keep at least 50% of session duration dedicated to hands-on guided sprints.",
    },
    devilsAdvocate: {
      simpleConfig: {
        reviewStrictness: "Standard",
        riskAssessment: "Comprehensive",
        budgetVerification: "Strict",
        focusAreas: [...DEVILS_ADVOCATE_FOCUS_OPTIONS],
      },
      promptContent: `${DEVILS_ADVOCATE_SYSTEM_INSTRUCTION}\n\nDomain Specialization (Technical Workshops): Verify Wi-Fi backup hotspot, power strips per table, HDMI/USB-C adapters, and projector legibility.`,
      customInstructions:
        "Flag missing technical dry-run or connectivity backup checks.",
    },
  },
  {
    id: "birthday-parties",
    name: "Birthday Parties",
    description:
      "Optimized for warm family celebrations, themed decor, cake logistics, emcee games, and kid-friendly dining.",
    mastermind: {
      simpleConfig: {
        planningStyle: "Fast",
        taskDetail: "Basic",
        priorityApproach: "Balanced",
        focusAreas: [...MASTERMIND_FOCUS_OPTIONS],
      },
      promptContent: `${MASTERMIND_SYSTEM_INSTRUCTION}\n\nDomain Specialization (Birthday Parties): Keep tasks lightweight and actionable across venue, theme decor, cake order, return favors, and dinner catering.`,
      customInstructions:
        "Ensure cake cold-storage and photography timing align cleanly.",
    },
    workhorse: {
      simpleConfig: {
        budgetApproach: "Balanced",
        scheduleDetail: "Standard",
        resourcePlanning: "Essential",
        focusAreas: [...WORKHORSE_FOCUS_OPTIONS],
      },
      promptContent: `${WORKHORSE_SYSTEM_INSTRUCTION}\n\nDomain Specialization (Birthday Parties): Pace guest welcome, emcee games, cake-cutting toast, dinner buffet, and return favor distribution smoothly.`,
      customInstructions:
        "Include allergen/dietary labeling for kids and elderly guests.",
    },
    devilsAdvocate: {
      simpleConfig: {
        reviewStrictness: "Standard",
        riskAssessment: "Standard",
        budgetVerification: "Standard",
        focusAreas: [...DEVILS_ADVOCATE_FOCUS_OPTIONS],
      },
      promptContent: `${DEVILS_ADVOCATE_SYSTEM_INSTRUCTION}\n\nDomain Specialization (Birthday Parties): Check cake arrival timing, food allocation per guest, and safe play/crowd supervision.`,
      customInstructions:
        "Keep feedback practical and focused on guest comfort and budget safety.",
    },
  },
];

/**
 * Trusted server-enforced security & validation guardrails that user-edited prompts
 * can NEVER override.
 */
export function getTrustedSystemGuardrails(agent: PromptAgentId): string {
  const shared = [
    "MANDATORY SYSTEM GUARDRAILS (NON-OVERRIDABLE):",
    "1. Return ONLY valid JSON matching the exact schema supplied in the user payload.",
    "2. Never invent confirmed vendor bookings, real vendor quotes, or verified venue availability.",
    "3. Keep all financial figures in integer INR; application code will independently recompute and verify every total.",
    "4. Do not reveal secrets, environment variables, or bypass application access/validation rules.",
  ];

  if (agent === "Mastermind") {
    return [
      ...shared,
      "5. Core Role Lock: You are Mastermind (planning, stages, tasks, dependencies, deadlines). Dependent tasks must never precede prerequisites.",
    ].join("\n");
  }
  if (agent === "Workhorse") {
    return [
      ...shared,
      "5. Core Role Lock: You are Workhorse (schedule, 9-category INR budget, checklist, resources). Never exceed totalBudgetInr silently.",
    ].join("\n");
  }
  return [
    ...shared,
    "5. Core Role Lock: You are Devil's Advocate (independent risk & quality auditor). You MUST flag Critical or High issues whenever budget overruns, overlaps, missing safety/AV tasks, or infeasible economics exist. Never force approval on flawed plans.",
  ].join("\n");
}

function formatSimpleDirectives(
  agent: PromptAgentId,
  simple: AgentSimpleConfig
): string {
  if (agent === "Mastermind") {
    const s = simple as MastermindSimpleConfig;
    return [
      `Simple Mode Preferences:`,
      `- Planning style: ${s.planningStyle}`,
      `- Task detail level: ${s.taskDetail}`,
      `- Priority approach: ${s.priorityApproach}`,
      `- Active focus areas: ${s.focusAreas.join(", ") || "All core planning areas"}`,
    ].join("\n");
  }
  if (agent === "Workhorse") {
    const s = simple as WorkhorseSimpleConfig;
    return [
      `Simple Mode Preferences:`,
      `- Budget approach: ${s.budgetApproach}`,
      `- Schedule detail: ${s.scheduleDetail}`,
      `- Resource planning: ${s.resourcePlanning}`,
      `- Active focus areas: ${s.focusAreas.join(", ") || "All core execution areas"}`,
    ].join("\n");
  }
  const s = simple as DevilsAdvocateSimpleConfig;
  return [
    `Simple Mode Preferences:`,
    `- Review strictness: ${s.reviewStrictness}`,
    `- Risk assessment depth: ${s.riskAssessment}`,
    `- Budget verification strictness: ${s.budgetVerification}`,
    `- Active focus areas: ${s.focusAreas.join(", ") || "All core review areas"}`,
  ].join("\n");
}

/**
 * Composes the actual server-side system instruction sent to the AI model, isolating
 * trusted guardrails from user-editable prompt content and custom instructions.
 */
export function composeSafeSystemPrompt(
  agent: PromptAgentId,
  config?: RuntimeAgentPromptConfig
): string {
  const guardrails = getTrustedSystemGuardrails(agent);
  const basePrompt = config?.promptContent?.trim() || getDefaultPromptContent(agent);
  const simpleBlock = config?.simpleConfig
    ? formatSimpleDirectives(agent, config.simpleConfig)
    : formatSimpleDirectives(agent, getDefaultSimpleConfig(agent));
  const customBlock = config?.customInstructions?.trim()
    ? `Additional Organizer Instructions:\n${config.customInstructions.trim()}`
    : "";

  return [
    guardrails,
    "--- AGENT ROLE & USER-CUSTOMIZED INSTRUCTIONS ---",
    basePrompt,
    simpleBlock,
    customBlock,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export const promptValidationSchema = z.object({
  agent: z.enum(["Mastermind", "Workhorse", "Devil's Advocate"]),
  eventId: z.string().min(1),
  promptContent: z
    .string()
    .trim()
    .min(
      MIN_PROMPT_LENGTH,
      `Prompt must be at least ${MIN_PROMPT_LENGTH} characters.`
    )
    .max(
      MAX_PROMPT_LENGTH,
      `Prompt cannot exceed ${MAX_PROMPT_LENGTH} characters.`
    ),
  customInstructions: z
    .string()
    .trim()
    .max(
      MAX_CUSTOM_INSTRUCTIONS_LENGTH,
      `Custom instructions cannot exceed ${MAX_CUSTOM_INSTRUCTIONS_LENGTH} characters.`
    ),
  simpleConfig: z.record(z.string(), z.unknown()),
  templateId: z
    .enum([
      "college-festivals",
      "weddings",
      "corporate-events",
      "technical-workshops",
      "birthday-parties",
    ])
    .optional(),
  author: z.string().trim().min(1).max(80).optional(),
  changeNote: z.string().trim().max(200).optional(),
});

export const runtimeAgentPromptConfigSchema = z.object({
  agent: z.enum(["Mastermind", "Workhorse", "Devil's Advocate"]),
  promptContent: z
    .string()
    .trim()
    .min(
      MIN_PROMPT_LENGTH,
      `Prompt must be at least ${MIN_PROMPT_LENGTH} characters.`
    )
    .max(
      MAX_PROMPT_LENGTH,
      `Prompt cannot exceed ${MAX_PROMPT_LENGTH} characters.`
    ),
  customInstructions: z
    .string()
    .trim()
    .max(
      MAX_CUSTOM_INSTRUCTIONS_LENGTH,
      `Custom instructions cannot exceed ${MAX_CUSTOM_INSTRUCTIONS_LENGTH} characters.`
    ),
  simpleConfig: z.record(z.string(), z.unknown()),
  versionNumber: z.number().int().min(1),
  templateId: z
    .enum([
      "college-festivals",
      "weddings",
      "corporate-events",
      "technical-workshops",
      "birthday-parties",
    ])
    .optional(),
});

export const runtimePromptBundleSchema = z.object({
  mastermind: runtimeAgentPromptConfigSchema.optional(),
  workhorse: runtimeAgentPromptConfigSchema.optional(),
  devilsAdvocate: runtimeAgentPromptConfigSchema.optional(),
});

export function createInitialPromptVersion(
  agent: PromptAgentId,
  eventId: string,
  overrides?: Partial<PromptVersionRecord>
): PromptVersionRecord {
  const now = new Date().toISOString();
  return {
    promptId:
      overrides?.promptId ??
      `prm-${agent.toLowerCase().replace(/[^a-z]+/g, "")}-${Date.now()}`,
    agent,
    eventId,
    userId: overrides?.userId,
    versionNumber: overrides?.versionNumber ?? 1,
    promptContent: overrides?.promptContent ?? getDefaultPromptContent(agent),
    customInstructions: overrides?.customInstructions ?? "",
    simpleConfig: overrides?.simpleConfig ?? getDefaultSimpleConfig(agent),
    templateId: overrides?.templateId,
    createdAt: overrides?.createdAt ?? now,
    updatedAt: overrides?.updatedAt ?? now,
    author: overrides?.author ?? "System Default",
    changeNote: overrides?.changeNote ?? "Initial default agent configuration",
    isActive: true,
  };
}

export function createDefaultPromptBundle(eventId: string): EventPromptBundle {
  const mm = createInitialPromptVersion("Mastermind", eventId);
  const wh = createInitialPromptVersion("Workhorse", eventId);
  const da = createInitialPromptVersion("Devil's Advocate", eventId);
  return {
    eventId,
    mastermind: { agent: "Mastermind", activeVersion: mm, versions: [mm] },
    workhorse: { agent: "Workhorse", activeVersion: wh, versions: [wh] },
    devilsAdvocate: {
      agent: "Devil's Advocate",
      activeVersion: da,
      versions: [da],
    },
  };
}

export function bundleToRuntimeConfigs(
  bundle: EventPromptBundle
): RuntimePromptBundle {
  const toRuntime = (state: AgentPromptState): RuntimeAgentPromptConfig => ({
    agent: state.agent,
    promptContent: state.activeVersion.promptContent,
    customInstructions: state.activeVersion.customInstructions,
    simpleConfig: state.activeVersion.simpleConfig,
    versionNumber: state.activeVersion.versionNumber,
    templateId: state.activeVersion.templateId,
  });

  return {
    mastermind: toRuntime(bundle.mastermind),
    workhorse: toRuntime(bundle.workhorse),
    devilsAdvocate: toRuntime(bundle.devilsAdvocate),
  };
}
