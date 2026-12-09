"use client";

import { motion } from "motion/react";
import { Loader2 } from "lucide-react";
import {
  deriveCollaborationTimeline,
  deriveLiveAgentWorkspace,
} from "@/lib/agent-insights";
import {
  AgentActivityEntry,
  EventInput,
  OrchestrationStatus,
} from "@/types/event-plan";
import { AgentWorkspace } from "./AgentWorkspace";
import { CollaborationTimeline } from "./CollaborationTimeline";
import { OrchestrationStatusBadge } from "./StatusBadges";

interface LiveOrchestrationTrackerProps {
  input: EventInput | null;
  status: OrchestrationStatus;
  cycle: number;
  maxCycles: number;
  statusMessage: string;
  logs: AgentActivityEntry[];
}

export function LiveOrchestrationTracker({
  input,
  status,
  cycle,
  maxCycles,
  statusMessage,
  logs,
}: LiveOrchestrationTrackerProps) {
  const liveSnapshot = deriveLiveAgentWorkspace({
    input,
    liveStatus: status,
    liveCycle: cycle,
    liveLogs: logs,
  });

  const liveTimeline = input
    ? deriveCollaborationTimeline({
        input,
        logs,
        orchestrationStatus: status,
        reviewCyclesCompleted: cycle,
        maxReviewCycles: maxCycles,
        isLive: true,
      })
    : [];

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-5"
    >
      <div className="rounded-xl border border-[#C7D2FE] bg-[var(--bg-surface)] p-5 shadow-xs dark:border-indigo-700 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Loader2 className="h-5 w-5 animate-spin text-[#2E47A3] dark:text-[#93C5FD]" />
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                Multi-Agent Orchestration Running
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                {statusMessage}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {cycle > 0 && (
              <span className="rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-2.5 py-1 font-mono text-xs font-medium text-[var(--text-secondary)]">
                Review Cycle {cycle}/{maxCycles}
              </span>
            )}
            <OrchestrationStatusBadge status={status} />
          </div>
        </div>
      </div>

      <AgentWorkspace liveSnapshot={liveSnapshot} />

      {liveTimeline.length > 0 && (
        <CollaborationTimeline stages={liveTimeline} compact />
      )}
    </motion.div>
  );
}
