import { PersistenceSource } from "@/types/event-plan";
import {
  createDefaultPromptBundle,
  createInitialPromptVersion,
} from "@/lib/prompt-studio";
import {
  AgentPromptState,
  EventPromptBundle,
  PromptAgentId,
  PromptVersionRecord,
} from "@/types/prompt-studio";

const PROMPT_BUNDLE_STORAGE_KEY = "the-agent-trio.prompt-bundles.v1";
const UNLOCKED_EVENTS_STORAGE_KEY = "the-agent-trio.prompt-studio-unlocked.v1";

function readAllLocalBundles(): Record<string, EventPromptBundle> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(PROMPT_BUNDLE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, EventPromptBundle>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeAllLocalBundles(
  all: Record<string, EventPromptBundle>
): { saved: boolean; error?: string } {
  if (typeof window === "undefined") {
    return { saved: false, error: "Window unavailable" };
  }
  try {
    window.localStorage.setItem(PROMPT_BUNDLE_STORAGE_KEY, JSON.stringify(all));
    return { saved: true };
  } catch (err) {
    return {
      saved: false,
      error: err instanceof Error ? err.message : "Local storage write failed.",
    };
  }
}

export function loadLocalPromptBundle(eventId: string): EventPromptBundle {
  const all = readAllLocalBundles();
  const existing = all[eventId];
  if (
    existing &&
    existing.mastermind?.activeVersion &&
    existing.workhorse?.activeVersion &&
    existing.devilsAdvocate?.activeVersion
  ) {
    return existing;
  }
  return createDefaultPromptBundle(eventId);
}

export function saveLocalPromptBundle(bundle: EventPromptBundle): {
  saved: boolean;
  error?: string;
} {
  const all = readAllLocalBundles();
  all[bundle.eventId] = bundle;
  return writeAllLocalBundles(all);
}

export function getUnlockedPromptStudioEvents(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(UNLOCKED_EVENTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function markPromptStudioUnlockedForEvent(eventId: string): void {
  if (typeof window === "undefined") return;
  try {
    const existing = getUnlockedPromptStudioEvents();
    if (!existing[eventId]) {
      existing[eventId] = new Date().toISOString();
      window.localStorage.setItem(
        UNLOCKED_EVENTS_STORAGE_KEY,
        JSON.stringify(existing)
      );
    }
  } catch {
    // Ignore storage error
  }
}

export function isPromptStudioUnlockedForEvent(
  eventId: string,
  orchestrationStatus: string
): boolean {
  if (orchestrationStatus === "Approved") return true;
  const unlocked = getUnlockedPromptStudioEvents();
  return Boolean(unlocked[eventId]);
}

function mergeVersionsIntoState(
  fallback: AgentPromptState,
  remoteVersions: PromptVersionRecord[],
  agent: PromptAgentId,
  eventId: string
): AgentPromptState {
  const matching = remoteVersions
    .filter((v) => v.agent === agent)
    .sort((a, b) => b.versionNumber - a.versionNumber);

  if (matching.length === 0) {
    return fallback.versions.length > 0
      ? fallback
      : {
          agent,
          activeVersion: createInitialPromptVersion(agent, eventId),
          versions: [createInitialPromptVersion(agent, eventId)],
        };
  }

  const activeVersion =
    matching.find((v) => v.isActive) ?? matching[0];
  return {
    agent,
    activeVersion,
    versions: matching,
  };
}

export async function hydratePromptBundle(
  eventId: string,
  persistenceSource: PersistenceSource
): Promise<{
  bundle: EventPromptBundle;
  source: PersistenceSource;
  error?: string;
}> {
  const localBundle = loadLocalPromptBundle(eventId);
  if (persistenceSource !== "supabase") {
    return { bundle: localBundle, source: "local-demo" };
  }

  try {
    const res = await fetch(
      `/api/prompts?eventId=${encodeURIComponent(eventId)}`
    );
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const payload = (await res.json()) as {
      source: PersistenceSource;
      versions: PromptVersionRecord[];
      error?: string;
    };

    if (!Array.isArray(payload.versions) || payload.versions.length === 0) {
      return {
        bundle: localBundle,
        source: payload.source ?? persistenceSource,
        error: payload.error,
      };
    }

    const hydrated: EventPromptBundle = {
      eventId,
      mastermind: mergeVersionsIntoState(
        localBundle.mastermind,
        payload.versions,
        "Mastermind",
        eventId
      ),
      workhorse: mergeVersionsIntoState(
        localBundle.workhorse,
        payload.versions,
        "Workhorse",
        eventId
      ),
      devilsAdvocate: mergeVersionsIntoState(
        localBundle.devilsAdvocate,
        payload.versions,
        "Devil's Advocate",
        eventId
      ),
    };

    saveLocalPromptBundle(hydrated);
    return { bundle: hydrated, source: payload.source };
  } catch (err) {
    return {
      bundle: localBundle,
      source: "local-demo",
      error:
        err instanceof Error
          ? err.message
          : "Failed to load saved prompts from server.",
    };
  }
}

export function getAgentStateFromBundle(
  bundle: EventPromptBundle,
  agent: PromptAgentId
): AgentPromptState {
  if (agent === "Mastermind") return bundle.mastermind;
  if (agent === "Workhorse") return bundle.workhorse;
  return bundle.devilsAdvocate;
}

export function applyNewVersionToBundle(
  bundle: EventPromptBundle,
  nextVersion: PromptVersionRecord
): EventPromptBundle {
  const key =
    nextVersion.agent === "Mastermind"
      ? "mastermind"
      : nextVersion.agent === "Workhorse"
      ? "workhorse"
      : "devilsAdvocate";

  const existingState = bundle[key];
  const updatedVersions = [
    { ...nextVersion, isActive: true },
    ...existingState.versions.map((v) => ({ ...v, isActive: false })),
  ];

  return {
    ...bundle,
    [key]: {
      agent: nextVersion.agent,
      activeVersion: { ...nextVersion, isActive: true },
      versions: updatedVersions,
    },
  };
}
