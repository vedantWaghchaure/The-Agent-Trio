"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  Loader2,
  RefreshCw,
} from "lucide-react";
import type { DatabaseHealthResult } from "@/lib/persistence";
import {
  createChangeLogEntry,
  mergePlanPreservingManualEdits,
  reconcileEventPlan,
} from "@/lib/calculations";
import {
  createDefaultPromptBundle,
} from "@/lib/prompt-studio";
import {
  hydratePromptBundle,
  isPromptStudioUnlockedForEvent,
  markPromptStudioUnlockedForEvent,
} from "@/lib/prompt-studio-storage";
import {
  AgentActivityEntry,
  EventInput,
  EventPlanRecord,
  OrchestrationProgressEvent,
  OrchestrationStatus,
  PersistenceSource,
} from "@/types/event-plan";
import {
  EventPromptBundle,
  PromptAgentId,
  RuntimeAgentPromptConfig,
  RuntimePromptBundle,
} from "@/types/prompt-studio";
import { EventDashboard } from "./EventDashboard";
import { EventPlannerForm } from "./EventPlannerForm";
import { LandingSection } from "./LandingSection";
import { LiveOrchestrationTracker } from "./LiveOrchestrationTracker";
import { PromptStudioModal } from "./PromptStudioModal";
import { RegenerationDiffModal } from "./RegenerationDiffModal";
import { SavedPlansBar } from "./SavedPlansBar";
import { ThemeToggle } from "./ThemeToggle";

const LOCAL_STORAGE_KEY = "the-agent-trio.saved-plans.v1";

function createUuidV4(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

interface AgentTrioWorkspaceProps {
  initialLiveAiAvailable: boolean;
  initialPersistenceSource: PersistenceSource;
  initialDbHealth: DatabaseHealthResult;
  initialRemotePlans: EventPlanRecord[];
  initialRemoteLoadError?: string;
}

export function AgentTrioWorkspace({
  initialLiveAiAvailable,
  initialPersistenceSource,
  initialDbHealth,
  initialRemotePlans,
  initialRemoteLoadError,
}: AgentTrioWorkspaceProps) {
  const [dbHealth, setDbHealth] =
    useState<DatabaseHealthResult>(initialDbHealth);
  const [isCheckingDb, setIsCheckingDb] = useState(false);
  const [showSetupGuide, setShowSetupGuide] = useState(false);
  const [saveState, setSaveState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [isReloadingPlans, setIsReloadingPlans] = useState(false);
  const [plansLoadError, setPlansLoadError] = useState<string | null>(
    initialRemoteLoadError ?? null
  );
  const activePersistenceSource = dbHealth.persistenceSource;
  const [savedPlans, setSavedPlans] = useState<EventPlanRecord[]>(() =>
    initialRemotePlans.map(reconcileEventPlan)
  );
  const [activePlan, setActivePlan] = useState<EventPlanRecord | null>(
    initialRemotePlans[0] ? reconcileEventPlan(initialRemotePlans[0]) : null
  );
  const [undoStack, setUndoStack] = useState<EventPlanRecord[]>([]);

  const [isGenerating, setIsGenerating] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [pendingRegeneratedPlan, setPendingRegeneratedPlan] =
    useState<EventPlanRecord | null>(null);
  const [activeInput, setActiveInput] = useState<EventInput | null>(null);
  const [liveStatus, setLiveStatus] =
    useState<OrchestrationStatus>("Planning");
  const [liveCycle, setLiveCycle] = useState(0);
  const [liveMaxCycles, setLiveMaxCycles] = useState(3);
  const [liveMessage, setLiveMessage] = useState("Initializing Agent Trio...");
  const [liveLogs, setLiveLogs] = useState<AgentActivityEntry[]>([]);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [promptStudioOpen, setPromptStudioOpen] = useState(false);
  const [promptBundle, setPromptBundle] = useState<EventPromptBundle | null>(
    null
  );
  const [promptPersistenceNote, setPromptPersistenceNote] = useState(
    initialPersistenceSource === "supabase"
      ? "Cloud Database Persistence (Supabase)"
      : "Local Demo Persistence (Browser Storage)"
  );
  const [promptStudioUnlocked, setPromptStudioUnlocked] = useState(false);

  // Sync Prompt Studio unlock gate & hydrate versioned prompt bundle when activePlan changes
  const activePlanId = activePlan?.id ?? null;
  const activePlanStatus = activePlan?.orchestrationStatus ?? null;

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      if (!activePlanId || !activePlanStatus) {
        setPromptBundle(null);
        setPromptStudioUnlocked(false);
        setPromptStudioOpen(false);
        return;
      }

      if (activePlanStatus === "Approved") {
        markPromptStudioUnlockedForEvent(activePlanId);
      }
      setPromptStudioUnlocked(
        isPromptStudioUnlockedForEvent(activePlanId, activePlanStatus)
      );

      hydratePromptBundle(activePlanId, activePersistenceSource).then(
        (res) => {
          if (cancelled) return;
          setPromptBundle(res.bundle);
          setPromptPersistenceNote(
            res.source === "supabase"
              ? "Cloud Database Persistence (Supabase)"
              : "Local Demo Persistence (Browser Storage)"
          );
        }
      );
    });

    return () => {
      cancelled = true;
    };
  }, [activePlanId, activePlanStatus, activePersistenceSource]);

  // Load local browser demo plans if Supabase is not configured
  useEffect(() => {
    if (initialPersistenceSource === "supabase") return;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as EventPlanRecord[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          const reconciled = parsed.map(reconcileEventPlan);
          setSavedPlans(reconciled);
          setActivePlan(reconciled[0]);
        }
      } catch {
        // Ignore malformed localStorage cache
      }
    });
    return () => {
      active = false;
    };
  }, [initialPersistenceSource]);

  const persistLocalPlans = (plans: EventPlanRecord[]): boolean => {
    if (activePersistenceSource !== "local-demo") return true;
    try {
      window.localStorage.setItem(
        LOCAL_STORAGE_KEY,
        JSON.stringify(plans.slice(0, 10))
      );
      setSaveError(null);
      return true;
    } catch (err) {
      setSaveError(
        `Local browser storage save failed (${
          err instanceof Error ? err.message : "storage quota exceeded"
        }). Your unsaved edits remain active in memory — export a JSON backup.`
      );
      return false;
    }
  };

  const persistPlanSafely = async (
    plan: EventPlanRecord,
    updatedList: EventPlanRecord[]
  ) => {
    if (plan.persistenceSource === "supabase" && activePersistenceSource === "supabase") {
      setSaveState("saving");
      try {
        const res = await fetch(`/api/plans/${encodeURIComponent(plan.id)}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(plan),
        });
        const payload = (await res.json().catch(() => null)) as {
          saved?: boolean;
          source?: PersistenceSource;
          savedAt?: string;
          error?: string;
        } | null;

        if (!res.ok || !payload?.saved || payload.source !== "supabase") {
          throw new Error(
            payload?.error || `HTTP ${res.status} — database save unsuccessful`
          );
        }
        setSaveError(null);
        setSaveState("saved");
        setLastSavedAt(payload.savedAt ?? new Date().toISOString());
      } catch (err) {
        setSaveState("error");
        setSaveError(
          `Database save failed (${
            err instanceof Error ? err.message : "network error"
          }). Your unsaved edits are preserved on screen — retry save or export JSON.`
        );
      }
    } else {
      const ok = persistLocalPlans(updatedList);
      setSaveState(ok ? "saved" : "error");
      if (ok) setLastSavedAt(new Date().toISOString());
    }
  };

  const handleRecheckDatabase = async () => {
    setIsCheckingDb(true);
    try {
      const res = await fetch("/api/health");
      const data = (await res.json().catch(() => null)) as {
        dbHealth?: DatabaseHealthResult;
      } | null;
      if (data?.dbHealth) {
        setDbHealth(data.dbHealth);
        if (data.dbHealth.status === "connected") {
          await handleReloadPlansFromDb();
        }
      }
    } finally {
      setIsCheckingDb(false);
    }
  };

  const handleReloadPlansFromDb = async () => {
    setIsReloadingPlans(true);
    setPlansLoadError(null);
    try {
      const res = await fetch("/api/plans");
      const data = (await res.json().catch(() => null)) as {
        source?: PersistenceSource;
        plans?: EventPlanRecord[];
        error?: string;
      } | null;
      if (!res.ok || data?.error) {
        throw new Error(
          data?.error || `Failed loading events from database (HTTP ${res.status}).`
        );
      }
      if (Array.isArray(data?.plans)) {
        const reconciled = data.plans.map(reconcileEventPlan);
        setSavedPlans(reconciled);
        if (activePlan) {
          const matching = reconciled.find((p) => p.id === activePlan.id);
          if (matching) setActivePlan(matching);
        } else if (reconciled[0]) {
          setActivePlan(reconciled[0]);
        }
      }
    } catch (err) {
      setPlansLoadError(
        err instanceof Error ? err.message : "Failed reloading plans from PostgreSQL."
      );
    } finally {
      setIsReloadingPlans(false);
    }
  };

  const scrollToForm = () => {
    const el = document.getElementById("event-planner-form");
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const streamPlanFromApi = async (
    input: EventInput,
    preferDemoMode: boolean,
    promptConfigs?: RuntimePromptBundle
  ): Promise<EventPlanRecord> => {
    setLiveStatus("Planning");
    setLiveCycle(0);
    setLiveMaxCycles(3);
    setLiveMessage("Dispatching event brief to Mastermind...");
    setLiveLogs([]);

    const response = await fetch("/api/plan/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input, preferDemoMode, promptConfigs }),
    });

    if (!response.ok) {
      const errBody = await response.json().catch(() => null);
      throw new Error(
        errBody?.error || `Request failed with status ${response.status}`
      );
    }

    if (!response.body) {
      throw new Error("Server did not return a readable stream.");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let completedPlan: EventPlanRecord | null = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split("\n\n");
      buffer = events.pop() ?? "";

      for (const rawEvent of events) {
        const line = rawEvent.split("\n").find((l) => l.startsWith("data: "));
        if (!line) continue;

        const payload = JSON.parse(
          line.slice(6)
        ) as OrchestrationProgressEvent;

        if (payload.type === "status") {
          if (payload.status) setLiveStatus(payload.status);
          if (typeof payload.cycle === "number") setLiveCycle(payload.cycle);
          if (typeof payload.maxCycles === "number")
            setLiveMaxCycles(payload.maxCycles);
          if (payload.message) setLiveMessage(payload.message);
        } else if (payload.type === "agent_log" && payload.log) {
          setLiveLogs((prev) => [...prev, payload.log!]);
        } else if (payload.type === "complete" && payload.plan) {
          completedPlan = payload.plan;
        } else if (payload.type === "error") {
          throw new Error(payload.error || "Agent orchestration failed.");
        }
      }
    }

    if (!completedPlan) {
      throw new Error("Orchestration stream ended without a final plan.");
    }

    return reconcileEventPlan(completedPlan);
  };

  const handleGeneratePlan = async (
    input: EventInput,
    preferDemoMode: boolean
  ) => {
    setIsGenerating(true);
    setActiveInput(input);
    setErrorBanner(null);

    try {
      const completedPlan = await streamPlanFromApi(input, preferDemoMode);
      setUndoStack([]);
      setActivePlan(completedPlan);
      const updated = [
        completedPlan,
        ...savedPlans.filter((p) => p.id !== completedPlan.id),
      ];
      setSavedPlans(updated);
      if (completedPlan.persistenceSource === "supabase") {
        setSaveState("saved");
        setLastSavedAt(completedPlan.updatedAt);
        setSaveError(null);
      } else {
        persistLocalPlans(updated);
        setSaveState("idle");
      }
    } catch (err) {
      setLiveStatus("Failed");
      setErrorBanner(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred while planning the event."
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRegenerateActivePlan = async (
    promptConfigs?: RuntimePromptBundle
  ) => {
    if (!activePlan || isGenerating || isRegenerating) return;
    setIsRegenerating(true);
    setActiveInput(activePlan.input);
    setErrorBanner(null);

    try {
      const preferDemo = activePlan.mode !== "live-ai";
      const regenerated = await streamPlanFromApi(
        activePlan.input,
        preferDemo,
        promptConfigs
      );
      setPendingRegeneratedPlan(regenerated);
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? `Regeneration failed (your current plan was preserved): ${err.message}`
          : "Regeneration failed; your current plan was preserved."
      );
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleRerunSingleAgent = async (
    agent: PromptAgentId,
    config: RuntimeAgentPromptConfig
  ) => {
    if (!activePlan || isGenerating || isRegenerating) return;
    setIsRegenerating(true);
    setErrorBanner(null);

    try {
      const res = await fetch("/api/prompts/rerun-agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agent,
          promptConfig: config,
          currentPlan: activePlan,
          preferDemoMode: activePlan.mode !== "live-ai",
          persistImmediately: false,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        plan?: EventPlanRecord;
        error?: string;
      } | null;
      if (!res.ok || !data?.plan) {
        throw new Error(data?.error || `Single-agent rerun failed (HTTP ${res.status}).`);
      }
      setPendingRegeneratedPlan(reconcileEventPlan(data.plan));
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? `${agent} rerun failed (your verified plan was preserved): ${err.message}`
          : `${agent} rerun failed; your verified plan was preserved.`
      );
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleUpdatePlan = async (
    updatedRaw: EventPlanRecord,
    options?: { skipUndo?: boolean }
  ) => {
    let updated = reconcileEventPlan(updatedRaw);
    if (!options?.skipUndo && activePlan && activePlan.id === updated.id) {
      const prevTop = activePlan.changeHistory?.[0];
      const nextTop = updated.changeHistory?.[0];
      const isRapidSameAction =
        prevTop &&
        nextTop &&
        prevTop.actor === "User" &&
        nextTop.actor === "User" &&
        prevTop.action === nextTop.action &&
        Date.parse(nextTop.timestamp) - Date.parse(prevTop.timestamp) < 1500;

      if (isRapidSameAction && prevTop && nextTop) {
        const mergedTop = {
          ...nextTop,
          previousValue: prevTop.previousValue,
        };
        updated = {
          ...updated,
          changeHistory: [
            mergedTop,
            ...(activePlan.changeHistory?.slice(1) ?? []),
          ],
        };
      } else {
        setUndoStack((prev) => [activePlan, ...prev].slice(0, 20));
      }
    }

    setActivePlan(updated);
    const nextList = savedPlans.map((p) => (p.id === updated.id ? updated : p));
    setSavedPlans(nextList);
    await persistPlanSafely(updated, nextList);
  };

  const handleUndo = async () => {
    if (undoStack.length === 0 || !activePlan) return;
    const [previousSnapshot, ...rest] = undoStack;
    const undoneEntry = activePlan.changeHistory?.[0];
    const restored: EventPlanRecord = reconcileEventPlan({
      ...previousSnapshot,
      updatedAt: new Date().toISOString(),
      changeHistory: [
        createChangeLogEntry({
          actor: "User",
          section: undoneEntry?.section ?? "Plan",
          action: undoneEntry
            ? `Undid: ${undoneEntry.action}`
            : "Undid last manual change",
          previousValue: undoneEntry?.updatedValue,
          updatedValue: undoneEntry?.previousValue,
        }),
        ...(activePlan.changeHistory ?? []),
      ].slice(0, 60),
    });

    setUndoStack(rest);
    setActivePlan(restored);
    const nextList = savedPlans.map((p) =>
      p.id === restored.id ? restored : p
    );
    setSavedPlans(nextList);
    await persistPlanSafely(restored, nextList);
  };

  const handleDeletePlan = async (id: string) => {
    const prevPlans = savedPlans;
    const prevActive = activePlan;
    const next = savedPlans.filter((p) => p.id !== id);
    setSavedPlans(next);
    persistLocalPlans(next);
    if (activePlan?.id === id) {
      setUndoStack([]);
      setActivePlan(next[0] ?? null);
    }

    if (activePersistenceSource === "supabase") {
      try {
        const res = await fetch(`/api/plans/${encodeURIComponent(id)}`, {
          method: "DELETE",
        });
        const data = (await res.json().catch(() => null)) as {
          deleted?: boolean;
          error?: string;
        } | null;
        if (!res.ok || !data?.deleted) {
          throw new Error(data?.error || `HTTP ${res.status}`);
        }
        setSaveError(null);
      } catch (err) {
        setSavedPlans(prevPlans);
        setActivePlan(prevActive);
        setSaveError(
          `Database delete failed (${
            err instanceof Error ? err.message : "network error"
          }). Event was restored in UI.`
        );
      }
    }
  };

  const handleDownloadBackup = () => {
    if (!activePlan) return;
    const blob = new Blob([JSON.stringify(activePlan, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activePlan.eventName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")}-backup.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex min-h-screen flex-col">
      {/* Top Bar */}
      <header className="no-print sticky top-0 z-30 border-b border-[var(--border-default)] bg-[var(--bg-canvas)]/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#14181F] font-serif text-lg text-white dark:bg-[#F1EFE9] dark:text-[#111317]">
              3
            </div>
            <div>
              <span className="text-sm font-bold tracking-tight text-[var(--text-primary)]">
                The Agent Trio
              </span>
              <span className="ml-2 hidden rounded bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)] sm:inline-block">
                AI Event Planner
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden text-xs text-[var(--text-muted)] md:inline">
              {initialLiveAiAvailable
                ? "Server AI: Gemini Ready"
                : "Mode: Deterministic Demo Engine"}
            </span>
            <ThemeToggle />
            <button
              type="button"
              onClick={scrollToForm}
              className="cursor-pointer rounded-lg bg-[#14181F] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#262D3B] dark:bg-[#F1EFE9] dark:text-[#111317] dark:hover:bg-white"
            >
              Plan My Event
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <div className="no-print">
          <LandingSection onStartPlanning={scrollToForm} />
        </div>

        <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
          <div className="no-print">
            <EventPlannerForm
              liveAiAvailable={initialLiveAiAvailable}
              isSubmitting={isGenerating || isRegenerating}
              onSubmit={handleGeneratePlan}
            />
          </div>

          {errorBanner && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-4 text-sm text-[#991B1B] dark:border-red-700 dark:bg-red-950/60 dark:text-red-200">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-semibold">Orchestration Error</p>
                <p className="mt-0.5 text-xs">{errorBanner}</p>
              </div>
            </div>
          )}

          {saveError && activePlan && (
            <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-4 text-xs text-[#991B1B] dark:border-red-700 dark:bg-red-950/60 dark:text-red-200">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">Unsaved Changes — Save Failed</p>
                  <p className="mt-0.5">{saveError}</p>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => persistPlanSafely(activePlan, savedPlans)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#B91C1C] px-3 py-1.5 font-semibold text-white hover:bg-[#991B1B]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry Save
                </button>
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#FCA5A5] bg-white px-3 py-1.5 font-semibold text-[#991B1B] dark:bg-zinc-900 dark:text-red-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download JSON Backup
                </button>
              </div>
            </div>
          )}

          {(isGenerating || isRegenerating) && (
            <LiveOrchestrationTracker
              input={activeInput}
              status={liveStatus}
              cycle={liveCycle}
              maxCycles={liveMaxCycles}
              statusMessage={liveMessage}
              logs={liveLogs}
            />
          )}

          {/* DATABASE PERSISTENCE STATUS BAR */}
          <div className="no-print rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                {dbHealth.status === "connected" ? (
                  <Database className="mt-0.5 h-4 w-4 shrink-0 text-[#166534] dark:text-emerald-300" />
                ) : (
                  <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309] dark:text-amber-300" />
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      {dbHealth.status === "connected"
                        ? "Permanent Database Persistence Active (Supabase PostgreSQL)"
                        : dbHealth.status === "schema_missing"
                        ? "Supabase Connected — Schema Setup Incomplete"
                        : dbHealth.status === "error"
                        ? "Supabase Connection Error — Demo Fallback Active"
                        : "Local Browser Session (Demo Persistence — No Remote Database Configured)"}
                    </span>
                    {saveState === "saving" && (
                      <span className="inline-flex items-center gap-1 rounded bg-[#EEF2FF] px-2 py-0.5 text-[11px] font-semibold text-[#2E47A3] dark:bg-indigo-950/60 dark:text-indigo-200">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Saving changes...
                      </span>
                    )}
                    {saveState === "saved" && lastSavedAt && (
                      <span className="inline-flex items-center gap-1 rounded bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-semibold text-[#166534] dark:bg-emerald-950/60 dark:text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        {activePersistenceSource === "supabase"
                          ? "Saved to Supabase"
                          : "Saved in Local Demo"}{" "}
                        ({new Date(lastSavedAt).toLocaleTimeString()})
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    {dbHealth.message}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {dbHealth.status !== "connected" && (
                  <button
                    type="button"
                    onClick={() => setShowSetupGuide((prev) => !prev)}
                    className="cursor-pointer rounded-lg border border-[var(--border-input)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    {showSetupGuide
                      ? "Hide Setup Guide"
                      : "Configure Supabase Env"}
                  </button>
                )}
                <button
                  type="button"
                  disabled={isCheckingDb}
                  onClick={handleRecheckDatabase}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
                >
                  {isCheckingDb ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  Verify DB Connection
                </button>
              </div>
            </div>

            {showSetupGuide && dbHealth.status !== "connected" && (
              <div className="mt-3 rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-3.5 text-xs text-[var(--text-secondary)]">
                <p className="font-semibold text-[var(--text-primary)]">
                  Required Server Environment Variables (.env.local) &amp;
                  PostgreSQL Schema
                </p>
                <p className="mt-1">
                  Add these environment variables to{" "}
                  <code className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[11px]">
                    .env.local
                  </code>{" "}
                  on the server (keep{" "}
                  <code className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[11px]">
                    SUPABASE_SERVICE_ROLE_KEY
                  </code>{" "}
                  strictly server-only — never prefix it with{" "}
                  <code className="font-mono text-[11px]">NEXT_PUBLIC_</code>):
                </p>
                <pre className="mt-2 overflow-x-auto rounded border border-[var(--border-default)] bg-[var(--bg-code)] p-2.5 font-mono text-[11px] text-[var(--text-code)]">
{`NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-server-only-service-role-key`}
                </pre>
                <p className="mt-2">
                  Then run{" "}
                  <code className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[11px]">
                    supabase/schema.sql
                  </code>{" "}
                  in your Supabase SQL Editor to create{" "}
                  <span className="font-mono text-[11px]">
                    events, event_schedules, budget_allocations,
                    preparation_tasks, agent_executions, risk_reports,
                    agent_correction_history, prompt_versions
                  </span>{" "}
                  with Row Level Security, restart the Next.js server, and click{" "}
                  <strong>Verify DB Connection</strong>.
                </p>
              </div>
            )}
          </div>

          <SavedPlansBar
            plans={savedPlans}
            activePlanId={activePlan?.id ?? null}
            persistenceSource={activePersistenceSource}
            isReloading={isReloadingPlans}
            loadError={plansLoadError}
            onReloadFromDb={handleReloadPlansFromDb}
            onSelectPlan={(plan) => {
              setUndoStack([]);
              setActivePlan(reconcileEventPlan(plan));
              setErrorBanner(null);
            }}
            onDeletePlan={handleDeletePlan}
          />

          {activePlan && !isGenerating && (
            <EventDashboard
              plan={activePlan}
              canUndo={undoStack.length > 0}
              isRegenerating={isRegenerating}
              promptStudioUnlocked={promptStudioUnlocked}
              promptLockReason={
                activePlan.orchestrationStatus === "Approved"
                  ? "Unlocked for this verified event plan."
                  : `Locked because current review status is "${activePlan.orchestrationStatus}". Devil's Advocate must pass with zero Critical/High blocking issues before Prompt Studio unlocks.`
              }
              onOpenPromptStudio={() => {
                if (!promptStudioUnlocked) return;
                if (!promptBundle) {
                  setPromptBundle(createDefaultPromptBundle(activePlan.id));
                }
                setPromptStudioOpen(true);
              }}
              onUndo={handleUndo}
              onRegenerate={() => handleRegenerateActivePlan()}
              onUpdatePlan={handleUpdatePlan}
            />
          )}
        </div>
      </main>

      {promptStudioOpen && activePlan && promptBundle && promptStudioUnlocked && (
        <PromptStudioModal
          key={activePlan.id}
          open={promptStudioOpen}
          plan={activePlan}
          bundle={promptBundle}
          persistenceNote={promptPersistenceNote}
          isBusyRegenerating={isRegenerating || isGenerating}
          onClose={() => setPromptStudioOpen(false)}
          onBundleChange={(nextBundle) => setPromptBundle(nextBundle)}
          onRerunSingleAgent={handleRerunSingleAgent}
          onRerunAllAgents={handleRegenerateActivePlan}
        />
      )}

      {pendingRegeneratedPlan && activePlan && (
        <RegenerationDiffModal
          currentPlan={activePlan}
          regeneratedPlan={pendingRegeneratedPlan}
          onDiscard={() => setPendingRegeneratedPlan(null)}
          onReplaceCompletely={async () => {
            if (activePlan.orchestrationStatus === "Approved") {
              const archivedSnapshot: EventPlanRecord = {
                ...activePlan,
                id: createUuidV4(),
                eventName: `${activePlan.eventName} (Verified Snapshot)`,
              };
              const withSnapshot = [archivedSnapshot, ...savedPlans];
              setSavedPlans(withSnapshot);
              await persistPlanSafely(archivedSnapshot, withSnapshot);
            }
            const replacement = reconcileEventPlan({
              ...pendingRegeneratedPlan,
              id: activePlan.id,
              createdAt: activePlan.createdAt,
              updatedAt: new Date().toISOString(),
              changeHistory: [
                createChangeLogEntry({
                  actor: "User",
                  section: "Regeneration",
                  action: "Replaced entire plan with regenerated AI draft",
                }),
                ...(activePlan.changeHistory ?? []),
              ].slice(0, 60),
            });
            setPendingRegeneratedPlan(null);
            await handleUpdatePlan(replacement);
          }}
          onAcceptPreservingEdits={async () => {
            if (activePlan.orchestrationStatus === "Approved") {
              const archivedSnapshot: EventPlanRecord = {
                ...activePlan,
                id: createUuidV4(),
                eventName: `${activePlan.eventName} (Verified Snapshot)`,
              };
              const withSnapshot = [archivedSnapshot, ...savedPlans];
              setSavedPlans(withSnapshot);
              await persistPlanSafely(archivedSnapshot, withSnapshot);
            }
            const merged = mergePlanPreservingManualEdits(
              activePlan,
              pendingRegeneratedPlan
            );
            setPendingRegeneratedPlan(null);
            await handleUpdatePlan(merged);
          }}
        />
      )}

      <footer className="no-print border-t border-[var(--border-default)] bg-[var(--bg-surface)] py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-xs text-[var(--text-muted)] sm:flex-row sm:px-6 lg:px-8">
          <p>
            <strong className="text-[var(--text-primary)]">
              The Agent Trio
            </strong>{" "}
            — Three AI agents. One perfectly planned event.
          </p>
          <p>
            PromptWars × Syntax Squad • Mastermind • Workhorse • Devil&apos;s
            Advocate
          </p>
        </div>
      </footer>
    </div>
  );
}
