"use client";

import { CheckCircle2, RefreshCw, ShieldAlert, X } from "lucide-react";
import { formatINR } from "@/lib/calculations";
import { EventPlanRecord } from "@/types/event-plan";
import { OrchestrationStatusBadge } from "./StatusBadges";

interface RegenerationDiffModalProps {
  currentPlan: EventPlanRecord;
  regeneratedPlan: EventPlanRecord;
  onAcceptPreservingEdits: () => void;
  onReplaceCompletely: () => void;
  onDiscard: () => void;
}

export function RegenerationDiffModal({
  currentPlan,
  regeneratedPlan,
  onAcceptPreservingEdits,
  onReplaceCompletely,
  onDiscard,
}: RegenerationDiffModalProps) {
  const manualScheduleCount = currentPlan.schedule.filter(
    (s) => s.isUserCreated || s.isUserEdited
  ).length;
  const manualExpenseCount = currentPlan.budget.reduce(
    (acc, c) =>
      acc +
      c.expenseItems.filter((ei) => ei.isUserCreated || ei.isUserEdited).length,
    0
  );
  const manualBudgetCapCount = currentPlan.budget.filter(
    (c) => c.isUserEdited
  ).length;
  const completedChecklistCount = currentPlan.checklist.filter(
    (c) => c.completed
  ).length;
  const userChecklistCount = currentPlan.checklist.filter(
    (c) => c.isUserCreated
  ).length;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="regen-diff-title"
    >
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 shadow-xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 rounded-lg bg-[#2E47A3] p-2 text-white">
              <RefreshCw className="h-4 w-4" />
            </div>
            <div>
              <h3
                id="regen-diff-title"
                className="text-base font-bold text-[var(--text-primary)]"
              >
                Compare Regenerated Plan Before Accepting
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Review changes between your current plan and the newly generated
                AI draft. Nothing has been overwritten yet.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDiscard}
            aria-label="Close regeneration comparison"
            className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Comparison Grid */}
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Current Plan (Active)
              </span>
              <OrchestrationStatusBadge
                status={currentPlan.orchestrationStatus}
              />
            </div>
            <dl className="mt-3 space-y-1.5 text-[var(--text-secondary)]">
              <div className="flex justify-between">
                <dt>Schedule Slots</dt>
                <dd className="font-mono font-semibold text-[var(--text-primary)]">
                  {currentPlan.schedule.length} ({manualScheduleCount} user-edited)
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>Category Allocations</dt>
                <dd className="font-mono font-semibold text-[var(--text-primary)]">
                  {formatINR(currentPlan.budgetSummary.totalAllocated)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>Projected Expenditure</dt>
                <dd className="font-mono font-semibold text-[var(--text-primary)]">
                  {formatINR(currentPlan.budgetSummary.totalEstimatedExpense)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>Checklist Completed</dt>
                <dd className="font-mono font-semibold text-[var(--text-primary)]">
                  {completedChecklistCount}/{currentPlan.checklist.length}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>Open Risks</dt>
                <dd className="font-mono font-semibold text-[var(--text-primary)]">
                  {currentPlan.risks.length}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-lg border border-[#C7D2FE] bg-[#EEF2FF]/60 p-4 text-xs dark:border-indigo-700 dark:bg-indigo-950/30">
            <div className="flex items-center justify-between">
              <span className="font-bold uppercase tracking-wider text-[#2E47A3] dark:text-indigo-200">
                New AI Regenerated Draft
              </span>
              <OrchestrationStatusBadge
                status={regeneratedPlan.orchestrationStatus}
              />
            </div>
            <dl className="mt-3 space-y-1.5 text-[var(--text-secondary)]">
              <div className="flex justify-between">
                <dt>Schedule Slots</dt>
                <dd className="font-mono font-semibold text-[var(--text-primary)]">
                  {regeneratedPlan.schedule.length} ({regeneratedPlan.scheduleConflicts.length} conflicts)
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>Category Allocations</dt>
                <dd className="font-mono font-semibold text-[var(--text-primary)]">
                  {formatINR(regeneratedPlan.budgetSummary.totalAllocated)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>Projected Expenditure</dt>
                <dd className="font-mono font-semibold text-[var(--text-primary)]">
                  {formatINR(regeneratedPlan.budgetSummary.totalEstimatedExpense)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>Checklist Generated</dt>
                <dd className="font-mono font-semibold text-[var(--text-primary)]">
                  {regeneratedPlan.checklist.length} tasks
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>Review Cycles</dt>
                <dd className="font-mono font-semibold text-[var(--text-primary)]">
                  {regeneratedPlan.reviewCyclesCompleted}/{regeneratedPlan.maxReviewCycles}
                </dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Manual Edits Preservation Summary */}
        <div className="mt-4 rounded-lg border border-[#BBF7D0] bg-[#F6FCF8] p-3.5 text-xs text-[#14532D] dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
          <div className="flex items-center gap-1.5 font-semibold">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Manual Edits Protected When Merging:</span>
          </div>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
            <li>
              {manualScheduleCount} user-created or user-edited schedule slot(s)
            </li>
            <li>
              {manualBudgetCapCount} user-edited category cap(s) &{" "}
              {manualExpenseCount} user-created/edited expense line item(s)
            </li>
            <li>
              {completedChecklistCount} completed checklist state(s) &{" "}
              {userChecklistCount} custom checklist task(s)
            </li>
          </ul>
        </div>

        {regeneratedPlan.orchestrationStatus === "Completed With Warnings" && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#FCD34D] bg-[#FFFBEB] p-3 text-xs text-[#92400E] dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              The regenerated plan finished with warnings (not auto-approved).
            </span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
          <button
            type="button"
            onClick={onDiscard}
            className="cursor-pointer rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            Discard New Draft
          </button>
          <button
            type="button"
            onClick={onReplaceCompletely}
            className="cursor-pointer rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] dark:border-red-700 dark:bg-red-950/40 dark:text-red-200"
          >
            Replace Entire Plan
          </button>
          <button
            type="button"
            onClick={onAcceptPreservingEdits}
            className="cursor-pointer rounded-lg bg-[#166534] px-4 py-2 text-xs font-semibold text-white hover:bg-[#14532D]"
          >
            Accept &amp; Preserve My Edits
          </button>
        </div>
      </div>
    </div>
  );
}
