"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  FlaskConical,
  GitCompare,
  History,
  Lock,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import {
  bundleToRuntimeConfigs,
  DEVILS_ADVOCATE_FOCUS_OPTIONS,
  getDefaultPromptContent,
  getDefaultSimpleConfig,
  getTrustedSystemGuardrails,
  MASTERMIND_FOCUS_OPTIONS,
  MAX_CUSTOM_INSTRUCTIONS_LENGTH,
  MAX_PROMPT_LENGTH,
  MIN_PROMPT_LENGTH,
  PROMPT_TEMPLATES,
  promptValidationSchema,
  WORKHORSE_FOCUS_OPTIONS,
} from "@/lib/prompt-studio";
import {
  applyNewVersionToBundle,
  getAgentStateFromBundle,
  saveLocalPromptBundle,
} from "@/lib/prompt-studio-storage";
import { EventInput, EventPlanRecord } from "@/types/event-plan";
import {
  AgentSimpleConfig,
  DevilsAdvocateSimpleConfig,
  EventPromptBundle,
  MastermindSimpleConfig,
  PromptAgentId,
  PromptTemplateDefinition,
  PromptTemplateId,
  PromptTestResult,
  PromptVersionRecord,
  RuntimeAgentPromptConfig,
  RuntimePromptBundle,
  WorkhorseSimpleConfig,
} from "@/types/prompt-studio";
import { ConfirmModal } from "./ConfirmModal";

interface PromptStudioModalProps {
  open: boolean;
  plan: EventPlanRecord;
  bundle: EventPromptBundle;
  persistenceNote: string;
  isBusyRegenerating: boolean;
  onClose: () => void;
  onBundleChange: (nextBundle: EventPromptBundle) => void;
  onRerunSingleAgent: (
    agent: PromptAgentId,
    config: RuntimeAgentPromptConfig
  ) => Promise<void>;
  onRerunAllAgents: (configs: RuntimePromptBundle) => Promise<void>;
}

const AGENTS: Array<{
  id: PromptAgentId;
  role: string;
  summary: string;
}> = [
  {
    id: "Mastermind",
    role: "Planning & Task Allocation",
    summary:
      "Controls event breakdown, stages, dependencies, deadlines, and planning assumptions.",
  },
  {
    id: "Workhorse",
    role: "Execution & Plan Generation",
    summary:
      "Controls chronological schedule pacing, budget allocation, checklist items, and resources.",
  },
  {
    id: "Devil's Advocate",
    role: "Risk Analysis & Quality Review",
    summary:
      "Controls audit strictness, missing-task detection, budget scrutiny, and correction feedback.",
  },
];

const SAMPLE_TEST_EVENT_INPUT: EventInput = {
  eventType: "College Fest",
  eventDate: new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10),
  totalBudgetInr: 250000,
  guestCount: 300,
  location: "Bengaluru Campus",
  venueInfo: "Main Auditorium & Open Quadrangle",
  durationHours: 10,
  specialRequirements: "Live audio/lighting rig and backup generator",
  foodPreferences: "Mixed veg/non-veg buffet & hydration stations",
  additionalInstructions: "Maintain strict INR 2.5L ceiling and zero overlaps.",
};

function agentThemeClasses(agent: PromptAgentId, active: boolean) {
  if (agent === "Mastermind") {
    return active
      ? "border-[var(--agent-mm-border)] bg-[var(--agent-mm-bg)] text-[var(--agent-mm-accent)]"
      : "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--agent-mm-border)]";
  }
  if (agent === "Workhorse") {
    return active
      ? "border-[var(--agent-wh-border)] bg-[var(--agent-wh-bg)] text-[var(--agent-wh-accent)]"
      : "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--agent-wh-border)]";
  }
  return active
    ? "border-[var(--agent-da-border)] bg-[var(--agent-da-bg)] text-[var(--agent-da-accent)]"
    : "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--agent-da-border)]";
}

function AgentIcon({
  agent,
  className = "h-4 w-4",
}: {
  agent: PromptAgentId;
  className?: string;
}) {
  if (agent === "Mastermind") return <Brain className={className} />;
  if (agent === "Workhorse") return <Settings className={className} />;
  return <ShieldCheck className={className} />;
}

function buildVersionRecord(params: {
  agent: PromptAgentId;
  eventId: string;
  versionNumber: number;
  promptContent: string;
  customInstructions: string;
  simpleConfig: AgentSimpleConfig;
  templateId?: PromptTemplateId;
  author: string;
  changeNote: string;
}): PromptVersionRecord {
  const now = new Date().toISOString();
  const slug = params.agent.toLowerCase().replace(/[^a-z]+/g, "");
  return {
    promptId: `prm-${slug}-${Date.now()}-${params.versionNumber}`,
    agent: params.agent,
    eventId: params.eventId,
    versionNumber: params.versionNumber,
    promptContent: params.promptContent,
    customInstructions: params.customInstructions,
    simpleConfig: params.simpleConfig,
    templateId: params.templateId,
    createdAt: now,
    updatedAt: now,
    author: params.author,
    changeNote: params.changeNote,
    isActive: true,
  };
}

export function PromptStudioModal({
  open,
  plan,
  bundle,
  persistenceNote,
  isBusyRegenerating,
  onClose,
  onBundleChange,
  onRerunSingleAgent,
  onRerunAllAgents,
}: PromptStudioModalProps) {
  const [activeAgent, setActiveAgent] = useState<PromptAgentId>("Mastermind");
  const activeState = getAgentStateFromBundle(bundle, activeAgent);
  const savedActive = activeState.activeVersion;

  // Draft editing state
  const [draftPrompt, setDraftPrompt] = useState(savedActive.promptContent);
  const [draftCustom, setDraftCustom] = useState(
    savedActive.customInstructions
  );
  const [draftSimple, setDraftSimple] = useState<AgentSimpleConfig>(
    savedActive.simpleConfig
  );
  const [draftTemplateId, setDraftTemplateId] = useState<
    PromptTemplateId | undefined
  >(savedActive.templateId);
  const [draftChangeNote, setDraftChangeNote] = useState("");

  // Section expansion & modals
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [guardrailsOpen, setGuardrailsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [compareVersionNum, setCompareVersionNum] = useState<number | null>(
    null
  );
  const [templatePreview, setTemplatePreview] =
    useState<PromptTemplateDefinition | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [pendingNavAction, setPendingNavAction] = useState<
    | { type: "close" }
    | { type: "switchAgent"; target: PromptAgentId }
    | null
  >(null);

  // Testing & action state
  const [testContextMode, setTestContextMode] = useState<"current" | "sample">(
    "current"
  );
  const [isTesting, setIsTesting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isApplyingTemplate, setIsApplyingTemplate] = useState(false);
  const [isRerunningSingle, setIsRerunningSingle] = useState(false);
  const [testResult, setTestResult] = useState<PromptTestResult | null>(null);
  const [showTestPromptPreview, setShowTestPromptPreview] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    kind: "success" | "error" | "info";
    text: string;
  } | null>(null);

  // Sync draft explicitly in handlers rather than inside useEffect
  const syncDraftFromVersion = (version: PromptVersionRecord) => {
    setDraftPrompt(version.promptContent);
    setDraftCustom(version.customInstructions);
    setDraftSimple(version.simpleConfig);
    setDraftTemplateId(version.templateId);
    setDraftChangeNote("");
    setTestResult(null);
    setCompareVersionNum(null);
  };

  const hasUnsavedChanges =
    draftPrompt.trim() !== savedActive.promptContent.trim() ||
    draftCustom.trim() !== savedActive.customInstructions.trim() ||
    JSON.stringify(draftSimple) !== JSON.stringify(savedActive.simpleConfig) ||
    draftTemplateId !== savedActive.templateId;

  const validationCheck = promptValidationSchema.safeParse({
    agent: activeAgent,
    eventId: plan.id,
    promptContent: draftPrompt,
    customInstructions: draftCustom,
    simpleConfig: draftSimple as unknown as Record<string, unknown>,
    templateId: draftTemplateId,
    changeNote: draftChangeNote.trim() || undefined,
  });

  const validationErrorMessage = (() => {
    if (validationCheck.success) return null;
    const flat = validationCheck.error.flatten().fieldErrors;
    return (
      flat.promptContent?.[0] ||
      flat.customInstructions?.[0] ||
      "Invalid prompt configuration."
    );
  })();

  if (!open) return null;

  const persistVersionToServerAndLocal = async (
    currentBundle: EventPromptBundle,
    version: PromptVersionRecord
  ): Promise<{
    nextBundle: EventPromptBundle;
    saved: boolean;
    message: string;
  }> => {
    const res = await fetch("/api/prompts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        promptId: version.promptId,
        agent: version.agent,
        eventId: version.eventId,
        versionNumber: version.versionNumber,
        promptContent: version.promptContent,
        customInstructions: version.customInstructions,
        simpleConfig: version.simpleConfig,
        templateId: version.templateId,
        author: version.author,
        changeNote: version.changeNote,
      }),
    });

    const data = (await res.json().catch(() => null)) as {
      saved?: boolean;
      source?: string;
      version?: PromptVersionRecord;
      error?: string;
    } | null;

    if (!res.ok || !data?.saved || !data.version) {
      return {
        nextBundle: currentBundle,
        saved: false,
        message: data?.error || `Save failed (HTTP ${res.status}).`,
      };
    }

    const updatedBundle = applyNewVersionToBundle(currentBundle, data.version);
    const localSave = saveLocalPromptBundle(updatedBundle);
    if (!localSave.saved && data.source !== "supabase") {
      return {
        nextBundle: currentBundle,
        saved: false,
        message: localSave.error || "Failed to save prompt in browser storage.",
      };
    }

    const storageLabel =
      data.source === "supabase"
        ? "Saved to Supabase PostgreSQL"
        : "Saved in Local Demo Browser Storage";

    return {
      nextBundle: updatedBundle,
      saved: true,
      message: `${version.agent} v${version.versionNumber} created (${storageLabel}).`,
    };
  };

  const handleSaveCurrentDraft = async (
    noteOverride?: string
  ): Promise<EventPromptBundle | null> => {
    if (!validationCheck.success) {
      setFeedbackBanner({
        kind: "error",
        text: validationErrorMessage || "Fix prompt validation errors first.",
      });
      return null;
    }

    setIsSaving(true);
    setFeedbackBanner(null);

    try {
      const nextVersionNum =
        Math.max(...activeState.versions.map((v) => v.versionNumber), 0) + 1;
      const newRecord = buildVersionRecord({
        agent: activeAgent,
        eventId: plan.id,
        versionNumber: nextVersionNum,
        promptContent: draftPrompt.trim(),
        customInstructions: draftCustom.trim(),
        simpleConfig: draftSimple,
        templateId: draftTemplateId,
        author: "Event Organizer",
        changeNote:
          noteOverride ||
          draftChangeNote.trim() ||
          `Updated ${activeAgent} prompt configuration`,
      });

      const result = await persistVersionToServerAndLocal(bundle, newRecord);
      if (!result.saved) {
        setFeedbackBanner({ kind: "error", text: result.message });
        return null;
      }

      onBundleChange(result.nextBundle);
      setDraftChangeNote("");
      setFeedbackBanner({ kind: "success", text: result.message });
      return result.nextBundle;
    } catch (err) {
      setFeedbackBanner({
        kind: "error",
        text:
          err instanceof Error ? err.message : "Failed to save prompt version.",
      });
      return null;
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmResetDefault = async () => {
    setResetConfirmOpen(false);
    setIsSaving(true);
    setFeedbackBanner(null);

    try {
      const nextVersionNum =
        Math.max(...activeState.versions.map((v) => v.versionNumber), 0) + 1;
      const resetRecord = buildVersionRecord({
        agent: activeAgent,
        eventId: plan.id,
        versionNumber: nextVersionNum,
        promptContent: getDefaultPromptContent(activeAgent),
        customInstructions: "",
        simpleConfig: getDefaultSimpleConfig(activeAgent),
        templateId: undefined,
        author: "Organizer (Reset to Default)",
        changeNote: `Restored default ${activeAgent} instructions (prior versions preserved)`,
      });

      const result = await persistVersionToServerAndLocal(bundle, resetRecord);
      if (!result.saved) {
        setFeedbackBanner({ kind: "error", text: result.message });
        return;
      }
      onBundleChange(result.nextBundle);
      syncDraftFromVersion(resetRecord);
      setFeedbackBanner({ kind: "success", text: result.message });
    } finally {
      setIsSaving(false);
    }
  };

  const handleRestoreHistoricalVersion = async (
    oldVersion: PromptVersionRecord
  ) => {
    setIsSaving(true);
    setFeedbackBanner(null);
    try {
      const nextVersionNum =
        Math.max(...activeState.versions.map((v) => v.versionNumber), 0) + 1;
      const restoredRecord = buildVersionRecord({
        agent: activeAgent,
        eventId: plan.id,
        versionNumber: nextVersionNum,
        promptContent: oldVersion.promptContent,
        customInstructions: oldVersion.customInstructions,
        simpleConfig: oldVersion.simpleConfig,
        templateId: oldVersion.templateId,
        author: "Organizer (Version Restore)",
        changeNote: `Restored from v${oldVersion.versionNumber}`,
      });

      const result = await persistVersionToServerAndLocal(
        bundle,
        restoredRecord
      );
      if (!result.saved) {
        setFeedbackBanner({ kind: "error", text: result.message });
        return;
      }
      onBundleChange(result.nextBundle);
      syncDraftFromVersion(restoredRecord);
      setFeedbackBanner({
        kind: "success",
        text: `Restored v${oldVersion.versionNumber} as new active version v${nextVersionNum} (history preserved).`,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleApplyTemplate = async (template: PromptTemplateDefinition) => {
    setIsApplyingTemplate(true);
    setFeedbackBanner(null);
    try {
      let workingBundle = bundle;

      const entries: Array<{
        agent: PromptAgentId;
        cfg: {
          simpleConfig: AgentSimpleConfig;
          promptContent: string;
          customInstructions: string;
        };
      }> = [
        { agent: "Mastermind", cfg: template.mastermind },
        { agent: "Workhorse", cfg: template.workhorse },
        { agent: "Devil's Advocate", cfg: template.devilsAdvocate },
      ];

      for (const item of entries) {
        const st = getAgentStateFromBundle(workingBundle, item.agent);
        const nextNum =
          Math.max(...st.versions.map((v) => v.versionNumber), 0) + 1;
        const versionRec = buildVersionRecord({
          agent: item.agent,
          eventId: plan.id,
          versionNumber: nextNum,
          promptContent: item.cfg.promptContent,
          customInstructions: item.cfg.customInstructions,
          simpleConfig: item.cfg.simpleConfig,
          templateId: template.id,
          author: `Template (${template.name})`,
          changeNote: `Applied "${template.name}" event template`,
        });

        const res = await persistVersionToServerAndLocal(
          workingBundle,
          versionRec
        );
        if (!res.saved) {
          setFeedbackBanner({ kind: "error", text: res.message });
          setTemplatePreview(null);
          return;
        }
        workingBundle = res.nextBundle;
      }

      onBundleChange(workingBundle);
      const updatedCurrent = getAgentStateFromBundle(
        workingBundle,
        activeAgent
      ).activeVersion;
      syncDraftFromVersion(updatedCurrent);
      setTemplatePreview(null);
      setFeedbackBanner({
        kind: "success",
        text: `Applied "${template.name}" across Mastermind, Workhorse, and Devil's Advocate as new saved versions.`,
      });
    } finally {
      setIsApplyingTemplate(false);
    }
  };

  const handleTestPrompt = async () => {
    if (!validationCheck.success) {
      setFeedbackBanner({
        kind: "error",
        text: validationErrorMessage || "Fix prompt validation errors before testing.",
      });
      return;
    }

    setIsTesting(true);
    setFeedbackBanner(null);

    try {
      const runtimeConfig: RuntimeAgentPromptConfig = {
        agent: activeAgent,
        promptContent: draftPrompt.trim(),
        customInstructions: draftCustom.trim(),
        simpleConfig: draftSimple,
        versionNumber: savedActive.versionNumber,
        templateId: draftTemplateId,
      };

      const res = await fetch("/api/prompts/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agent: activeAgent,
          promptConfig: runtimeConfig,
          input:
            testContextMode === "current"
              ? plan.input
              : SAMPLE_TEST_EVENT_INPUT,
          existingPlan: testContextMode === "current" ? plan : undefined,
          preferDemoMode: plan.mode !== "live-ai",
        }),
      });

      const payload = (await res.json().catch(() => null)) as {
        result?: PromptTestResult;
        error?: string;
      } | null;

      if (!res.ok || !payload?.result) {
        setFeedbackBanner({
          kind: "error",
          text: payload?.error || `Prompt test failed (HTTP ${res.status}).`,
        });
        return;
      }

      setTestResult(payload.result);
    } catch (err) {
      setFeedbackBanner({
        kind: "error",
        text: err instanceof Error ? err.message : "Prompt test failed.",
      });
    } finally {
      setIsTesting(false);
    }
  };

  const attemptAgentSwitch = (target: PromptAgentId) => {
    if (target === activeAgent) return;
    if (hasUnsavedChanges) {
      setPendingNavAction({ type: "switchAgent", target });
      return;
    }
    setActiveAgent(target);
    syncDraftFromVersion(getAgentStateFromBundle(bundle, target).activeVersion);
    setFeedbackBanner(null);
  };

  const attemptClose = () => {
    if (hasUnsavedChanges) {
      setPendingNavAction({ type: "close" });
      return;
    }
    onClose();
  };

  const handleNavDecision = async (decision: "save" | "discard" | "stay") => {
    const action = pendingNavAction;
    if (!action || decision === "stay") {
      setPendingNavAction(null);
      return;
    }

    let nextBundle = bundle;
    if (decision === "save") {
      const savedBundle = await handleSaveCurrentDraft();
      if (!savedBundle) return;
      nextBundle = savedBundle;
    }

    setPendingNavAction(null);
    setFeedbackBanner(null);
    if (action.type === "close") {
      onClose();
    } else if (action.type === "switchAgent") {
      setActiveAgent(action.target);
      syncDraftFromVersion(
        getAgentStateFromBundle(nextBundle, action.target).activeVersion
      );
    }
  };

  const handleTriggerSingleRerun = async () => {
    if (!validationCheck.success) {
      setFeedbackBanner({
        kind: "error",
        text: validationErrorMessage || "Fix prompt validation errors first.",
      });
      return;
    }

    let bundleToUse = bundle;
    if (hasUnsavedChanges) {
      const saved = await handleSaveCurrentDraft(
        `Saved before rerunning ${activeAgent}`
      );
      if (!saved) return;
      bundleToUse = saved;
    }

    const activeRuntime = bundleToRuntimeConfigs(bundleToUse);
    const agentConfig =
      activeAgent === "Mastermind"
        ? activeRuntime.mastermind
        : activeAgent === "Workhorse"
        ? activeRuntime.workhorse
        : activeRuntime.devilsAdvocate;

    if (!agentConfig) return;

    setIsRerunningSingle(true);
    try {
      await onRerunSingleAgent(activeAgent, agentConfig);
      onClose();
    } finally {
      setIsRerunningSingle(false);
    }
  };

  const handleTriggerAllRerun = async () => {
    let bundleToUse = bundle;
    if (hasUnsavedChanges) {
      if (!validationCheck.success) {
        setFeedbackBanner({
          kind: "error",
          text: validationErrorMessage || "Fix prompt validation errors first.",
        });
        return;
      }
      const saved = await handleSaveCurrentDraft(
        `Saved before rerunning all 3 agents`
      );
      if (!saved) return;
      bundleToUse = saved;
    }

    const configs = bundleToRuntimeConfigs(bundleToUse);
    onClose();
    await onRerunAllAgents(configs);
  };

  const toggleFocusArea = (area: string) => {
    const currentFocus = draftSimple.focusAreas ?? [];
    const exists = currentFocus.includes(area);
    const nextFocus = exists
      ? currentFocus.filter((item) => item !== area)
      : [...currentFocus, area];
    setDraftSimple({
      ...draftSimple,
      focusAreas: nextFocus,
    } as AgentSimpleConfig);
  };

  const comparedVersion =
    compareVersionNum !== null
      ? activeState.versions.find((v) => v.versionNumber === compareVersionNum) ??
        null
      : null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-[1px] sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="prompt-studio-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-xl">
        {/* TOP HEADER */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-default)] bg-[var(--bg-subtle)] px-5 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--agent-mm-border)] bg-[var(--agent-mm-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--agent-mm-accent)]">
                <Sparkles className="h-3 w-3" />
                Prompt Studio
              </span>
              <span className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                {persistenceNote}
              </span>
              {hasUnsavedChanges && (
                <span className="rounded-md border border-amber-400 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200">
                  Unsaved Changes ({activeAgent})
                </span>
              )}
            </div>
            <h3
              id="prompt-studio-title"
              className="mt-1.5 font-serif text-xl text-[var(--text-primary)] sm:text-2xl"
            >
              Customize Agent Prompts — {plan.eventName}
            </h3>
          </div>

          <button
            type="button"
            onClick={attemptClose}
            aria-label="Close Prompt Studio"
            className="cursor-pointer rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] p-2 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* BODY SCROLLABLE */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
          {/* FEEDBACK BANNER */}
          {feedbackBanner && (
            <div
              className={`flex items-start gap-2.5 rounded-lg border p-3 text-xs ${
                feedbackBanner.kind === "error"
                  ? "border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200"
                  : feedbackBanner.kind === "success"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
                  : "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
              }`}
            >
              {feedbackBanner.kind === "error" ? (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span>{feedbackBanner.text}</span>
            </div>
          )}

          {/* 5 EVENT TEMPLATES BAR */}
          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                  Event Prompt Templates (Updates All 3 Agents)
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Preview domain instructions and strategy presets for your event
                  format before applying.
                </p>
              </div>
              {draftTemplateId && (
                <span className="rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                  Active Template:{" "}
                  {PROMPT_TEMPLATES.find((t) => t.id === draftTemplateId)?.name ??
                    draftTemplateId}
                </span>
              )}
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {PROMPT_TEMPLATES.map((tpl) => {
                const isSelected = templatePreview?.id === tpl.id;
                const isCurrentActive = draftTemplateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() =>
                      setTemplatePreview((prev) =>
                        prev?.id === tpl.id ? null : tpl
                      )
                    }
                    className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                      isSelected || isCurrentActive
                        ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-surface)]"
                        : "border-[var(--border-input)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                    }`}
                  >
                    {tpl.name}
                  </button>
                );
              })}
            </div>

            {templatePreview && (
              <div className="mt-3 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-[var(--text-primary)]">
                      Preview: {templatePreview.name}
                    </h4>
                    <p className="mt-0.5 text-[var(--text-secondary)]">
                      {templatePreview.description}
                    </p>
                  </div>
                  {(hasUnsavedChanges ||
                    bundle.mastermind.versions.length > 1 ||
                    bundle.workhorse.versions.length > 1 ||
                    bundle.devilsAdvocate.versions.length > 1) && (
                    <span className="inline-flex items-center gap-1 rounded border border-amber-400 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Replaces active drafts (prior versions stay in history)
                    </span>
                  )}
                </div>

                <div className="mt-3 grid gap-3 md:grid-cols-3">
                  <div className="rounded-lg border border-[var(--agent-mm-border)] bg-[var(--agent-mm-bg)] p-3">
                    <p className="font-bold text-[var(--agent-mm-accent)]">
                      Mastermind
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                      {templatePreview.mastermind.simpleConfig.planningStyle} •{" "}
                      {templatePreview.mastermind.simpleConfig.taskDetail} •{" "}
                      {templatePreview.mastermind.simpleConfig.priorityApproach}
                    </p>
                    <p className="mt-1.5 text-[11px] text-[var(--text-primary)]">
                      {templatePreview.mastermind.customInstructions}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[var(--agent-wh-border)] bg-[var(--agent-wh-bg)] p-3">
                    <p className="font-bold text-[var(--agent-wh-accent)]">
                      Workhorse
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                      {templatePreview.workhorse.simpleConfig.budgetApproach} •{" "}
                      {templatePreview.workhorse.simpleConfig.scheduleDetail} •{" "}
                      {templatePreview.workhorse.simpleConfig.resourcePlanning}
                    </p>
                    <p className="mt-1.5 text-[11px] text-[var(--text-primary)]">
                      {templatePreview.workhorse.customInstructions}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[var(--agent-da-border)] bg-[var(--agent-da-bg)] p-3">
                    <p className="font-bold text-[var(--agent-da-accent)]">
                      Devil&apos;s Advocate
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                      {
                        templatePreview.devilsAdvocate.simpleConfig
                          .reviewStrictness
                      }{" "}
                      •{" "}
                      {
                        templatePreview.devilsAdvocate.simpleConfig
                          .riskAssessment
                      }{" "}
                      •{" "}
                      {
                        templatePreview.devilsAdvocate.simpleConfig
                          .budgetVerification
                      }
                    </p>
                    <p className="mt-1.5 text-[11px] text-[var(--text-primary)]">
                      {templatePreview.devilsAdvocate.customInstructions}
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setTemplatePreview(null)}
                    className="cursor-pointer rounded-lg border border-[var(--border-input)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isApplyingTemplate}
                    onClick={() => handleApplyTemplate(templatePreview)}
                    className="cursor-pointer rounded-lg bg-[var(--text-primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--bg-surface)] disabled:opacity-60"
                  >
                    {isApplyingTemplate
                      ? "Applying Template..."
                      : `Confirm & Apply "${templatePreview.name}"`}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 3 INDEPENDENT AGENT TABS */}
          <div className="grid gap-3 md:grid-cols-3">
            {AGENTS.map((item) => {
              const isSelected = activeAgent === item.id;
              const st = getAgentStateFromBundle(bundle, item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => attemptAgentSwitch(item.id)}
                  className={`cursor-pointer rounded-xl border p-3.5 text-left transition ${agentThemeClasses(
                    item.id,
                    isSelected
                  )}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                      <AgentIcon agent={item.id} />
                      {item.id}
                    </span>
                    <span className="rounded border border-current/25 bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] font-semibold">
                      v{st.activeVersion.versionNumber}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] font-medium opacity-85">
                    {item.role}
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                    {item.summary}
                  </p>
                </button>
              );
            })}
          </div>

          {/* SIMPLE MODE (DEFAULT VIEW) */}
          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
              <div>
                <h4 className="text-sm font-bold text-[var(--text-primary)]">
                  Simple Mode — {activeAgent} Configuration
                </h4>
                <p className="text-xs text-[var(--text-muted)]">
                  Adjust planning behavior without editing raw prompt text. These
                  controls update actual server-side agent instructions.
                </p>
              </div>
              <span className="rounded border border-[var(--border-default)] bg-[var(--bg-subtle)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-secondary)]">
                Active: v{savedActive.versionNumber} •{" "}
                {activeState.versions.length} version(s)
              </span>
            </div>

            {activeAgent === "Mastermind" && (
              <div className="mt-4 space-y-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="mm-planning-style"
                      className="block text-xs font-semibold text-[var(--text-primary)]"
                    >
                      Planning Style
                    </label>
                    <select
                      id="mm-planning-style"
                      value={
                        (draftSimple as MastermindSimpleConfig).planningStyle ??
                        "Balanced"
                      }
                      onChange={(e) =>
                        setDraftSimple({
                          ...(draftSimple as MastermindSimpleConfig),
                          planningStyle: e.target
                            .value as MastermindSimpleConfig["planningStyle"],
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    >
                      <option value="Balanced">Balanced</option>
                      <option value="Detailed">Detailed</option>
                      <option value="Fast">Fast</option>
                    </select>
                    <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                      Detailed adds granular milestones and tighter risk buffers;
                      Fast keeps core path lean.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="mm-task-detail"
                      className="block text-xs font-semibold text-[var(--text-primary)]"
                    >
                      Task Detail
                    </label>
                    <select
                      id="mm-task-detail"
                      value={
                        (draftSimple as MastermindSimpleConfig).taskDetail ??
                        "Detailed"
                      }
                      onChange={(e) =>
                        setDraftSimple({
                          ...(draftSimple as MastermindSimpleConfig),
                          taskDetail: e.target
                            .value as MastermindSimpleConfig["taskDetail"],
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    >
                      <option value="Basic">Basic</option>
                      <option value="Detailed">Detailed</option>
                    </select>
                    <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                      Controls task granularity, dependency links, and stage
                      handoff clarity.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="mm-priority-approach"
                      className="block text-xs font-semibold text-[var(--text-primary)]"
                    >
                      Priority Approach
                    </label>
                    <select
                      id="mm-priority-approach"
                      value={
                        (draftSimple as MastermindSimpleConfig)
                          .priorityApproach ?? "Balanced"
                      }
                      onChange={(e) =>
                        setDraftSimple({
                          ...(draftSimple as MastermindSimpleConfig),
                          priorityApproach: e.target
                            .value as MastermindSimpleConfig["priorityApproach"],
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    >
                      <option value="Balanced">Balanced</option>
                      <option value="Deadline-focused">Deadline-focused</option>
                    </select>
                    <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                      Deadline-focused elevates time-critical venue, AV, and
                      catering bookings to Critical priority.
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    Active Mastermind Focus Areas
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {MASTERMIND_FOCUS_OPTIONS.map((area) => {
                      const checked = (
                        draftSimple.focusAreas ?? []
                      ).includes(area);
                      return (
                        <button
                          key={area}
                          type="button"
                          onClick={() => toggleFocusArea(area)}
                          className={`cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                            checked
                              ? "border-[var(--agent-mm-border)] bg-[var(--agent-mm-bg)] text-[var(--agent-mm-accent)]"
                              : "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                          }`}
                        >
                          {checked ? "✓ " : "+ "}
                          {area}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {activeAgent === "Workhorse" && (
              <div className="mt-4 space-y-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="wh-budget-approach"
                      className="block text-xs font-semibold text-[var(--text-primary)]"
                    >
                      Budget Approach
                    </label>
                    <select
                      id="wh-budget-approach"
                      value={
                        (draftSimple as WorkhorseSimpleConfig).budgetApproach ??
                        "Balanced"
                      }
                      onChange={(e) =>
                        setDraftSimple({
                          ...(draftSimple as WorkhorseSimpleConfig),
                          budgetApproach: e.target
                            .value as WorkhorseSimpleConfig["budgetApproach"],
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    >
                      <option value="Cost-conscious">Cost-conscious</option>
                      <option value="Balanced">Balanced</option>
                      <option value="Quality-focused">Quality-focused</option>
                    </select>
                    <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                      Cost-conscious protects emergency buffers; Quality-focused
                      prioritizes guest experience &amp; AV.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="wh-schedule-detail"
                      className="block text-xs font-semibold text-[var(--text-primary)]"
                    >
                      Schedule Detail
                    </label>
                    <select
                      id="wh-schedule-detail"
                      value={
                        (draftSimple as WorkhorseSimpleConfig).scheduleDetail ??
                        "Detailed"
                      }
                      onChange={(e) =>
                        setDraftSimple({
                          ...(draftSimple as WorkhorseSimpleConfig),
                          scheduleDetail: e.target
                            .value as WorkhorseSimpleConfig["scheduleDetail"],
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    >
                      <option value="Standard">Standard</option>
                      <option value="Detailed">Detailed</option>
                    </select>
                    <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                      Detailed includes operational transitions, soundcheck
                      buffers, and setup blocks.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="wh-resource-planning"
                      className="block text-xs font-semibold text-[var(--text-primary)]"
                    >
                      Resource Planning
                    </label>
                    <select
                      id="wh-resource-planning"
                      value={
                        (draftSimple as WorkhorseSimpleConfig)
                          .resourcePlanning ?? "Comprehensive"
                      }
                      onChange={(e) =>
                        setDraftSimple({
                          ...(draftSimple as WorkhorseSimpleConfig),
                          resourcePlanning: e.target
                            .value as WorkhorseSimpleConfig["resourcePlanning"],
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    >
                      <option value="Essential">Essential</option>
                      <option value="Comprehensive">Comprehensive</option>
                    </select>
                    <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                      Comprehensive adds contingency kits, volunteer radios, and
                      backup equipment lists.
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    Active Workhorse Focus Areas
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {WORKHORSE_FOCUS_OPTIONS.map((area) => {
                      const checked = (
                        draftSimple.focusAreas ?? []
                      ).includes(area);
                      return (
                        <button
                          key={area}
                          type="button"
                          onClick={() => toggleFocusArea(area)}
                          className={`cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                            checked
                              ? "border-[var(--agent-wh-border)] bg-[var(--agent-wh-bg)] text-[var(--agent-wh-accent)]"
                              : "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                          }`}
                        >
                          {checked ? "✓ " : "+ "}
                          {area}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {activeAgent === "Devil's Advocate" && (
              <div className="mt-4 space-y-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="da-review-strictness"
                      className="block text-xs font-semibold text-[var(--text-primary)]"
                    >
                      Review Strictness
                    </label>
                    <select
                      id="da-review-strictness"
                      value={
                        (draftSimple as DevilsAdvocateSimpleConfig)
                          .reviewStrictness ?? "Strict"
                      }
                      onChange={(e) =>
                        setDraftSimple({
                          ...(draftSimple as DevilsAdvocateSimpleConfig),
                          reviewStrictness: e.target
                            .value as DevilsAdvocateSimpleConfig["reviewStrictness"],
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    >
                      <option value="Standard">Standard</option>
                      <option value="Strict">Strict</option>
                      <option value="Very Strict">Very Strict</option>
                    </select>
                    <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                      Critical rules remain locked; Strict / Very Strict adds
                      deeper operational &amp; buffer checks.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="da-risk-assessment"
                      className="block text-xs font-semibold text-[var(--text-primary)]"
                    >
                      Risk Assessment
                    </label>
                    <select
                      id="da-risk-assessment"
                      value={
                        (draftSimple as DevilsAdvocateSimpleConfig)
                          .riskAssessment ?? "Comprehensive"
                      }
                      onChange={(e) =>
                        setDraftSimple({
                          ...(draftSimple as DevilsAdvocateSimpleConfig),
                          riskAssessment: e.target
                            .value as DevilsAdvocateSimpleConfig["riskAssessment"],
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    >
                      <option value="Standard">Standard</option>
                      <option value="Comprehensive">Comprehensive</option>
                    </select>
                    <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                      Comprehensive probes crowd flow, single points of failure,
                      and weather/power contingencies.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="da-budget-verification"
                      className="block text-xs font-semibold text-[var(--text-primary)]"
                    >
                      Budget Verification
                    </label>
                    <select
                      id="da-budget-verification"
                      value={
                        (draftSimple as DevilsAdvocateSimpleConfig)
                          .budgetVerification ?? "Strict"
                      }
                      onChange={(e) =>
                        setDraftSimple({
                          ...(draftSimple as DevilsAdvocateSimpleConfig),
                          budgetVerification: e.target
                            .value as DevilsAdvocateSimpleConfig["budgetVerification"],
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    >
                      <option value="Standard">Standard</option>
                      <option value="Strict">Strict</option>
                    </select>
                    <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                      Strict checks per-guest food &amp; logistics economics
                      alongside emergency reserve margins.
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    Active Devil&apos;s Advocate Audit Areas
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {DEVILS_ADVOCATE_FOCUS_OPTIONS.map((area) => {
                      const checked = (
                        draftSimple.focusAreas ?? []
                      ).includes(area);
                      return (
                        <button
                          key={area}
                          type="button"
                          onClick={() => toggleFocusArea(area)}
                          className={`cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                            checked
                              ? "border-[var(--agent-da-border)] bg-[var(--agent-da-bg)] text-[var(--agent-da-accent)]"
                              : "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                          }`}
                        >
                          {checked ? "✓ " : "+ "}
                          {area}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* EXPANDABLE ADVANCED MODE */}
          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)]">
            <button
              type="button"
              onClick={() => setAdvancedOpen((prev) => !prev)}
              className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-left sm:px-5"
            >
              <div>
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--text-primary)]">
                  <Code2 className="h-4 w-4 text-[var(--text-muted)]" />
                  Advanced Mode — System Prompt, Custom Instructions &amp; Version
                  History
                </span>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Inspect non-overridable security guardrails, edit full
                  instructions, compare historical versions, or restore earlier
                  prompts.
                </p>
              </div>
              {advancedOpen ? (
                <ChevronUp className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
              )}
            </button>

            {advancedOpen && (
              <div className="space-y-4 border-t border-[var(--border-subtle)] p-4 sm:p-5">
                {/* TRUSTED GUARDRAILS (READ-ONLY) */}
                <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-3">
                  <button
                    type="button"
                    onClick={() => setGuardrailsOpen((p) => !p)}
                    className="flex w-full cursor-pointer items-center justify-between text-xs font-semibold text-[var(--text-primary)]"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Lock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300" />
                      Mandatory System Guardrails (Locked — Cannot Be
                      Overridden)
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {guardrailsOpen ? "Hide" : "Inspect"}
                    </span>
                  </button>
                  {guardrailsOpen && (
                    <pre className="mt-2 whitespace-pre-wrap rounded border border-[var(--border-default)] bg-[var(--bg-code)] p-3 font-mono text-[11px] text-[var(--text-code)]">
                      {getTrustedSystemGuardrails(activeAgent)}
                    </pre>
                  )}
                </div>

                {/* SYSTEM PROMPT TEXTAREA */}
                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="prompt-studio-system-textarea"
                      className="text-xs font-semibold text-[var(--text-primary)]"
                    >
                      {activeAgent} Editable System Prompt
                    </label>
                    <span className="font-mono text-[11px] text-[var(--text-muted)]">
                      {draftPrompt.trim().length} / {MAX_PROMPT_LENGTH} chars
                      (min {MIN_PROMPT_LENGTH})
                    </span>
                  </div>
                  <textarea
                    id="prompt-studio-system-textarea"
                    rows={7}
                    value={draftPrompt}
                    onChange={(e) => setDraftPrompt(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] p-3 font-mono text-xs leading-relaxed text-[var(--text-primary)] focus:border-[var(--text-primary)] focus:outline-none"
                  />
                </div>

                {/* CUSTOM INSTRUCTIONS */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="prompt-studio-custom-instructions"
                        className="text-xs font-semibold text-[var(--text-primary)]"
                      >
                        Additional Organizer Instructions
                      </label>
                      <span className="font-mono text-[11px] text-[var(--text-muted)]">
                        {draftCustom.trim().length} /{" "}
                        {MAX_CUSTOM_INSTRUCTIONS_LENGTH}
                      </span>
                    </div>
                    <textarea
                      id="prompt-studio-custom-instructions"
                      rows={3}
                      value={draftCustom}
                      onChange={(e) => setDraftCustom(e.target.value)}
                      placeholder="Optional constraints, vendor preferences, or emphasis rules..."
                      className="mt-1.5 w-full rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] p-2.5 text-xs text-[var(--text-primary)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="prompt-studio-change-note"
                      className="text-xs font-semibold text-[var(--text-primary)]"
                    >
                      Version Change Note (Optional)
                    </label>
                    <input
                      id="prompt-studio-change-note"
                      type="text"
                      maxLength={200}
                      value={draftChangeNote}
                      onChange={(e) => setDraftChangeNote(e.target.value)}
                      placeholder="e.g., Added backup AV & stricter buffet buffer"
                      className="mt-1.5 w-full rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    />
                    {validationErrorMessage && (
                      <p className="mt-2 text-xs font-medium text-red-700 dark:text-red-300">
                        {validationErrorMessage}
                      </p>
                    )}
                  </div>
                </div>

                {/* EDITOR CONTROLS */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isSaving || !validationCheck.success}
                      onClick={() => handleSaveCurrentDraft()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--text-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--bg-surface)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {isSaving ? "Saving Version..." : "Save Prompt (New Version)"}
                    </button>

                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => setResetConfirmOpen(true)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-input)] bg-[var(--bg-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset to Default
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setHistoryOpen((p) => !p)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <History className="h-3.5 w-3.5" />
                    Version History ({activeState.versions.length})
                  </button>
                </div>

                {/* VERSION HISTORY & COMPARISON */}
                {historyOpen && (
                  <div className="space-y-3 rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h5 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                        {activeAgent} Version History (Append-Only)
                      </h5>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        Restoring creates a new version entry without deleting
                        past versions.
                      </span>
                    </div>

                    <div className="space-y-2">
                      {activeState.versions.map((ver) => {
                        const isCurrentlyActive =
                          ver.versionNumber === savedActive.versionNumber;
                        const isComparing =
                          compareVersionNum === ver.versionNumber;
                        return (
                          <div
                            key={`${ver.promptId}-${ver.versionNumber}`}
                            className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-3 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-bold text-[var(--text-primary)]">
                                  v{ver.versionNumber}
                                </span>
                                {isCurrentlyActive && (
                                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                                    Active
                                  </span>
                                )}
                                <span className="text-[var(--text-secondary)]">
                                  {ver.author}
                                </span>
                                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                                  <Clock className="h-3 w-3" />
                                  {new Date(ver.createdAt).toLocaleString()}
                                </span>
                              </div>

                              <div className="flex flex-wrap gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCompareVersionNum(
                                      isComparing ? null : ver.versionNumber
                                    )
                                  }
                                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--border-input)] bg-[var(--bg-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                                >
                                  <GitCompare className="h-3 w-3" />
                                  {isComparing ? "Close Diff" : "Compare"}
                                </button>
                                {!isCurrentlyActive && (
                                  <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() =>
                                      handleRestoreHistoricalVersion(ver)
                                    }
                                    className="cursor-pointer rounded bg-[var(--text-primary)] px-2.5 py-1 text-[11px] font-semibold text-[var(--bg-surface)] disabled:opacity-50"
                                  >
                                    Restore as New Version
                                  </button>
                                )}
                              </div>
                            </div>
                            {ver.changeNote && (
                              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                                {ver.changeNote}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {comparedVersion && (
                      <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-3 text-xs">
                        <p className="font-bold text-[var(--text-primary)]">
                          Comparison: v{comparedVersion.versionNumber} vs Current
                          Draft (Base v{savedActive.versionNumber})
                        </p>
                        <div className="mt-2 grid gap-3 md:grid-cols-2">
                          <div>
                            <p className="mb-1 text-[11px] font-semibold text-[var(--text-muted)]">
                              Historical v{comparedVersion.versionNumber}
                            </p>
                            <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded border border-[var(--border-default)] bg-[var(--bg-code)] p-2 font-mono text-[11px] text-[var(--text-code)]">
                              {comparedVersion.promptContent}
                              {comparedVersion.customInstructions
                                ? `\n\n[Custom]: ${comparedVersion.customInstructions}`
                                : ""}
                            </pre>
                          </div>
                          <div>
                            <p className="mb-1 text-[11px] font-semibold text-[var(--text-muted)]">
                              Current Editor Draft
                            </p>
                            <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded border border-[var(--border-default)] bg-[var(--bg-code)] p-2 font-mono text-[11px] text-[var(--text-code)]">
                              {draftPrompt}
                              {draftCustom ? `\n\n[Custom]: ${draftCustom}` : ""}
                            </pre>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ISOLATED SINGLE-AGENT PROMPT TESTING */}
          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--text-primary)]">
                  <FlaskConical className="h-4 w-4 text-[var(--text-muted)]" />
                  Isolated Single-Agent Prompt Test ({activeAgent})
                </h4>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Runs only {activeAgent} in isolation. Does not modify your
                  verified plan, saved budget, schedule, or checklist.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Test event context"
                  value={testContextMode}
                  onChange={(e) =>
                    setTestContextMode(e.target.value as "current" | "sample")
                  }
                  className="rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)]"
                >
                  <option value="current">Current Event Context</option>
                  <option value="sample">
                    Sample Event (College Fest, 300 Guests)
                  </option>
                </select>

                <button
                  type="button"
                  disabled={isTesting || !validationCheck.success}
                  onClick={handleTestPrompt}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" />
                  {isTesting ? `Testing ${activeAgent}...` : "Test Prompt"}
                </button>
              </div>
            </div>

            {testResult && (
              <div className="mt-4 space-y-3 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded px-2 py-0.5 font-semibold ${
                        testResult.executionStatus === "Passed"
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                          : testResult.executionStatus === "Needs Correction"
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                          : "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                      }`}
                    >
                      {testResult.executionStatus}
                    </span>
                    <span className="rounded border border-[var(--border-default)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px]">
                      {testResult.mode === "live-ai"
                        ? "Live Gemini AI"
                        : "Deterministic Demo Engine"}
                    </span>
                    <span className="font-mono text-[11px] text-[var(--text-muted)]">
                      {testResult.durationMs} ms
                    </span>
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    Isolated execution — dashboard plan unchanged
                  </span>
                </div>

                <p className="text-[var(--text-secondary)]">
                  <strong>Validation:</strong>{" "}
                  {testResult.validationResult.message}
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Engine: {testResult.modeReason}
                </p>

                {testResult.error && (
                  <p className="rounded border border-red-300 bg-red-50 p-2 text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200">
                    {testResult.error}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowTestPromptPreview((p) => !p)}
                    className="cursor-pointer text-[11px] font-semibold text-[#2E47A3] hover:underline dark:text-indigo-300"
                  >
                    {showTestPromptPreview
                      ? "Hide Composed Server Prompt"
                      : "Inspect Composed Server Prompt"}
                  </button>
                </div>

                {showTestPromptPreview && (
                  <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded border border-[var(--border-default)] bg-[var(--bg-code)] p-2.5 font-mono text-[11px] text-[var(--text-code)]">
                    {testResult.systemPromptPreview}
                  </pre>
                )}

                <pre className="max-h-56 overflow-auto rounded border border-[var(--border-default)] bg-[var(--bg-code)] p-3 font-mono text-[11px] text-[var(--text-code)]">
                  {JSON.stringify(
                    {
                      testInput: testResult.testInput,
                      agentOutput: testResult.agentOutput,
                    },
                    null,
                    2
                  )}
                </pre>
              </div>
            )}
          </div>
        </div>

        {/* BOTTOM FOOTER ACTIONS */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-default)] bg-[var(--bg-subtle)] px-5 py-3.5">
          <p className="text-xs text-[var(--text-muted)]">
            <ShieldAlert className="mr-1 inline h-3.5 w-3.5 text-amber-600 dark:text-amber-300" />
            Reruns open a Previous vs. New Plan diff dialog — your current
            verified plan is preserved unless you confirm changes.
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isSaving || !hasUnsavedChanges || !validationCheck.success}
              onClick={() => handleSaveCurrentDraft()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Save className="h-3.5 w-3.5" />
              Save Configuration
            </button>

            <button
              type="button"
              disabled={
                isRerunningSingle ||
                isBusyRegenerating ||
                !validationCheck.success
              }
              onClick={handleTriggerSingleRerun}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--agent-wh-border)] bg-[var(--agent-wh-bg)] px-3 py-2 text-xs font-semibold text-[var(--agent-wh-accent)] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  isRerunningSingle ? "animate-spin" : ""
                }`}
              />
              {isRerunningSingle
                ? `Rerunning ${activeAgent}...`
                : `Rerun ${activeAgent}`}
            </button>

            <button
              type="button"
              disabled={isBusyRegenerating || !validationCheck.success}
              onClick={handleTriggerAllRerun}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--text-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--bg-surface)] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  isBusyRegenerating ? "animate-spin" : ""
                }`}
              />
              Rerun All Agents &amp; Compare
            </button>
          </div>
        </div>
      </div>

      {/* RESET TO DEFAULT CONFIRMATION */}
      <ConfirmModal
        open={resetConfirmOpen}
        title={`Reset ${activeAgent} prompt to default?`}
        description="This restores the default system instructions as a new version entry. Your current and historical prompt versions will remain recoverable in Version History."
        confirmLabel="Reset to Default"
        danger={false}
        onConfirm={handleConfirmResetDefault}
        onCancel={() => setResetConfirmOpen(false)}
      />

      {/* UNSAVED CHANGES GUARD MODAL */}
      {pendingNavAction && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 shadow-lg">
            <h4 className="text-sm font-bold text-[var(--text-primary)]">
              Unsaved changes in {activeAgent}
            </h4>
            <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
              You modified {activeAgent}&apos;s settings or prompt instructions.
              Do you want to save a new version before continuing?
            </p>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => handleNavDecision("stay")}
                className="cursor-pointer rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
              >
                Continue Editing
              </button>
              <button
                type="button"
                onClick={() => handleNavDecision("discard")}
                className="cursor-pointer rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
              >
                Discard Changes
              </button>
              <button
                type="button"
                disabled={!validationCheck.success}
                onClick={() => handleNavDecision("save")}
                className="cursor-pointer rounded-lg bg-[var(--text-primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--bg-surface)] disabled:opacity-50"
              >
                Save &amp; Continue
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
