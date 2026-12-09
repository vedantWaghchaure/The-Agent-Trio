"use client";

import { useState } from "react";
import {
  ArrowDown,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  GitBranch,
  RefreshCw,
} from "lucide-react";
import {
  CorrectionCycleSummary,
  TimelineStageItem,
} from "@/lib/agent-insights";
import { AgentPanelStatusBadge, SeverityBadge } from "./StatusBadges";

interface CollaborationTimelineProps {
  stages: TimelineStageItem[];
  correctionCycles?: CorrectionCycleSummary[];
  compact?: boolean;
}

function formatTimestamp(iso?: string): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function CollaborationTimeline({
  stages,
  correctionCycles = [],
  compact = false,
}: CollaborationTimelineProps) {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [rawIds, setRawIds] = useState<Record<string, boolean>>({});

  const toggle = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleRaw = (id: string) => {
    setRawIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 shadow-xs sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-4">
        <div className="flex items-center gap-2">
          <GitBranch className="h-4 w-4 text-[#2E47A3] dark:text-[#93C5FD]" />
          <div>
            <h3 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
              How Your Event Plan Was Built
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Real sequential pipeline trace from organizer input through
              correction loops to final quality gate.
            </p>
          </div>
        </div>
      </div>

      <ol className="mt-5 space-y-2">
        {stages.map((stage, idx) => {
          const isExpanded = Boolean(expandedIds[stage.id]);
          const showRaw = Boolean(rawIds[stage.id]);
          const isLast = idx === stages.length - 1;

          return (
            <li key={stage.id}>
              <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-3.5 sm:p-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-[#14181F] px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-white dark:bg-[#F1EFE9] dark:text-[#111317]">
                      {stage.stepLabel}
                    </span>
                    <span className="text-xs font-semibold text-[var(--text-muted)]">
                      {stage.agentLabel}
                    </span>
                    <AgentPanelStatusBadge status={stage.status} />
                  </div>

                  <div className="flex items-center gap-3 font-mono text-[11px] text-[var(--text-muted)]">
                    {stage.timestamp && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {formatTimestamp(stage.timestamp)}
                      </span>
                    )}
                    {stage.durationMs !== undefined && stage.durationMs > 0 && (
                      <span>{stage.durationMs}ms</span>
                    )}
                  </div>
                </div>

                <h4 className="mt-2 text-sm font-bold text-[var(--text-primary)]">
                  {stage.title}
                </h4>
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {stage.description}
                </p>

                {!compact &&
                  (stage.highlights.length > 0 || stage.details !== undefined) && (
                    <div className="mt-2.5">
                      <button
                        type="button"
                        onClick={() => toggle(stage.id)}
                        className="no-print inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#2E47A3] hover:underline dark:text-[#93C5FD]"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="h-3.5 w-3.5" />
                            Hide Execution Details
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" />
                            View Execution Details
                          </>
                        )}
                      </button>

                      {isExpanded && (
                        <div className="mt-2 space-y-2 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-3 text-xs">
                          {stage.highlights.length > 0 && (
                            <ul className="list-disc space-y-1 pl-4 text-[var(--text-secondary)]">
                              {stage.highlights.map((h, i) => (
                                <li key={i}>{h}</li>
                              ))}
                            </ul>
                          )}
                          {stage.details !== undefined && (
                            <div>
                              <button
                                type="button"
                                onClick={() => toggleRaw(stage.id)}
                                className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                              >
                                <Code2 className="h-3.5 w-3.5" />
                                {showRaw ? "Hide Raw JSON" : "Show Raw JSON"}
                              </button>
                              {showRaw && (
                                <pre className="mt-2 max-h-52 overflow-auto rounded bg-[var(--bg-code)] p-2.5 font-mono text-[11px] text-[var(--text-code)]">
                                  {JSON.stringify(stage.details, null, 2)}
                                </pre>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
              </div>

              {!isLast && (
                <div className="flex justify-center py-1 text-[var(--text-muted)]">
                  <ArrowDown className="h-3.5 w-3.5" />
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {/* Per-Cycle Correction History (Preserved Separately) */}
      {!compact && correctionCycles.length > 0 && (
        <div className="mt-6 border-t border-[var(--border-subtle)] pt-5">
          <div className="flex items-center gap-2">
            <RefreshCw className="h-4 w-4 text-[var(--agent-da-accent)]" />
            <h4 className="text-sm font-bold text-[var(--text-primary)]">
              Review & Correction Cycle History ({correctionCycles.length}/3)
            </h4>
          </div>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Every cycle is preserved without overwriting earlier outputs.
          </p>

          <div className="mt-3 space-y-3">
            {correctionCycles.map((cyc) => (
              <div
                key={cyc.cycle}
                className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold text-[var(--text-primary)]">
                    Cycle {cyc.cycle}
                  </span>
                  <span className="font-medium text-[var(--text-secondary)]">
                    {cyc.subsequentResult}
                  </span>
                </div>

                {cyc.workhorseLog && (
                  <p className="mt-1.5 text-[var(--text-secondary)]">
                    <strong className="text-[var(--agent-wh-accent)]">
                      Workhorse:
                    </strong>{" "}
                    {cyc.workhorseLog.headline}
                    {cyc.sectionsCorrected.length > 0
                      ? ` (Corrected: ${cyc.sectionsCorrected.join(", ")})`
                      : ""}
                  </p>
                )}

                {cyc.issuesFound.length > 0 ? (
                  <div className="mt-2 space-y-1.5">
                    <p className="font-semibold text-[var(--agent-da-accent)]">
                      Devil&apos;s Advocate Findings ({cyc.issuesFound.length}):
                    </p>
                    <ul className="space-y-1">
                      {cyc.issuesFound.map((issue) => (
                        <li
                          key={issue.id}
                          className="flex flex-wrap items-center gap-2 rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5"
                        >
                          <SeverityBadge severity={issue.severity} />
                          <span className="font-semibold text-[var(--text-primary)]">
                            {issue.title}
                          </span>
                          <span className="text-[var(--text-muted)]">
                            — {issue.suggestedSolution}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="mt-1.5 text-[#166534] dark:text-emerald-300">
                    Devil&apos;s Advocate found zero blocking issues in Cycle{" "}
                    {cyc.cycle}.
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
