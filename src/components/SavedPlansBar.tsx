"use client";

import { useState } from "react";
import { History, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { formatINR } from "@/lib/calculations";
import { EventPlanRecord, PersistenceSource } from "@/types/event-plan";
import { ConfirmModal } from "./ConfirmModal";
import { OrchestrationStatusBadge } from "./StatusBadges";

interface SavedPlansBarProps {
  plans: EventPlanRecord[];
  activePlanId: string | null;
  persistenceSource: PersistenceSource;
  isReloading?: boolean;
  loadError?: string | null;
  onReloadFromDb?: () => void;
  onSelectPlan: (plan: EventPlanRecord) => void;
  onDeletePlan: (id: string) => void;
}

export function SavedPlansBar({
  plans,
  activePlanId,
  persistenceSource,
  isReloading = false,
  loadError = null,
  onReloadFromDb,
  onSelectPlan,
  onDeletePlan,
}: SavedPlansBarProps) {
  const [pendingDeletePlan, setPendingDeletePlan] = useState<{
    id: string;
    name: string;
  } | null>(null);

  if (plans.length === 0 && persistenceSource !== "supabase" && !loadError) {
    return null;
  }

  return (
    <div className="no-print rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          <History className="h-4 w-4 text-[#2E47A3] dark:text-[#93C5FD]" />
          <span>Saved Event Plans ({plans.length})</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-[var(--text-muted)]">
            {persistenceSource === "supabase"
              ? "Synced with Supabase PostgreSQL"
              : "Local Browser Storage (Demo Persistence — not stored in remote database)"}
          </span>
          {persistenceSource === "supabase" && onReloadFromDb && (
            <button
              type="button"
              disabled={isReloading}
              onClick={onReloadFromDb}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--border-input)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
            >
              {isReloading ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <RefreshCw className="h-3 w-3" />
              )}
              {isReloading ? "Loading..." : "Reload from DB"}
            </button>
          )}
        </div>
      </div>

      {loadError && (
        <p className="mt-2 rounded-md border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B] dark:border-red-700 dark:bg-red-950/50 dark:text-red-200">
          {loadError}
        </p>
      )}

      {plans.length === 0 ? (
        <p className="mt-3 text-xs text-[var(--text-muted)]">
          No saved events found in Supabase PostgreSQL yet. Generate an event
          plan above to save it permanently.
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        {plans.map((p) => {
          const isActive = p.id === activePlanId;
          return (
            <div
              key={p.id}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs transition ${
                isActive
                  ? "border-[#2E47A3] bg-[#EEF2FF]/70 dark:border-indigo-500 dark:bg-indigo-950/50"
                  : "border-[var(--border-default)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)]"
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectPlan(p)}
                className="flex cursor-pointer flex-col items-start text-left"
              >
                <span className="font-semibold text-[var(--text-primary)]">
                  {p.eventName}
                </span>
                <span className="mt-0.5 flex items-center gap-2 font-mono text-[11px] text-[var(--text-muted)]">
                  <span>{formatINR(p.input.totalBudgetInr)}</span>
                  <span>•</span>
                  <span>{p.input.guestCount} guests</span>
                </span>
              </button>
              <OrchestrationStatusBadge status={p.orchestrationStatus} />
              <button
                type="button"
                onClick={() =>
                  setPendingDeletePlan({ id: p.id, name: p.eventName })
                }
                title="Delete saved plan"
                aria-label={`Delete ${p.eventName}`}
                className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[#B91C1C] dark:hover:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      <ConfirmModal
        open={pendingDeletePlan !== null}
        title="Delete Saved Event Plan?"
        description={
          pendingDeletePlan
            ? `Permanently delete "${pendingDeletePlan.name}" from ${
                persistenceSource === "supabase"
                  ? "Supabase PostgreSQL"
                  : "Local Browser Storage"
              }? This cannot be undone.`
            : ""
        }
        confirmLabel="Delete Plan"
        onCancel={() => setPendingDeletePlan(null)}
        onConfirm={() => {
          if (pendingDeletePlan) {
            onDeletePlan(pendingDeletePlan.id);
            setPendingDeletePlan(null);
          }
        }}
      />
    </div>
  );
}
