"use client";

import { History, RotateCcw } from "lucide-react";
import { ChangeActor, ChangeLogEntry } from "@/types/event-plan";

interface ChangeHistoryPanelProps {
  entries: ChangeLogEntry[];
  canUndo: boolean;
  onUndo: () => void;
}

function actorBadgeClass(actor: ChangeActor): string {
  switch (actor) {
    case "User":
      return "border-[#C7D2FE] bg-[#EEF2FF] text-[#2E47A3] dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200";
    case "Mastermind":
      return "border-[var(--agent-mm-border)] bg-[var(--agent-mm-bg)] text-[var(--agent-mm-accent)]";
    case "Workhorse":
      return "border-[var(--agent-wh-border)] bg-[var(--agent-wh-bg)] text-[var(--agent-wh-accent)]";
    case "Devil's Advocate":
      return "border-[var(--agent-da-border)] bg-[var(--agent-da-bg)] text-[var(--agent-da-accent)]";
    default:
      return "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]";
  }
}

export function ChangeHistoryPanel({
  entries,
  canUndo,
  onUndo,
}: ChangeHistoryPanelProps) {
  return (
    <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 shadow-xs sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-[#2E47A3] dark:text-[#93C5FD]" />
          <div>
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              Change History &amp; Audit Trail ({entries.length})
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Every user modification and AI agent action is recorded with
              timestamps, actor attribution, and previous/updated values.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          className="no-print inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-input)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Undo Last Manual Change
        </button>
      </div>

      {entries.length === 0 ? (
        <div className="mt-4 rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
          No modifications recorded yet.
        </div>
      ) : (
        <div className="mt-4 max-h-72 space-y-2 overflow-y-auto pr-1">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className="flex flex-col gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${actorBadgeClass(entry.actor)}`}
                  >
                    {entry.actor}
                  </span>
                  <span className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                    {entry.section}
                  </span>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {entry.action}
                  </span>
                </div>

                {(entry.previousValue || entry.updatedValue) && (
                  <p className="font-mono text-[11px] text-[var(--text-secondary)]">
                    {entry.previousValue ? `${entry.previousValue} → ` : ""}
                    {entry.updatedValue ?? ""}
                  </p>
                )}
              </div>

              <span className="shrink-0 font-mono text-[11px] text-[var(--text-muted)]">
                {new Date(entry.timestamp).toLocaleString("en-IN", {
                  dateStyle: "short",
                  timeStyle: "medium",
                })}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
