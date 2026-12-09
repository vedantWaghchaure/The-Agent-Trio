"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  IndianRupee,
  Info,
  Plus,
  ShieldCheck,
  Trash2,
  Wand2,
} from "lucide-react";
import { formatINR } from "@/lib/calculations";
import {
  BudgetCategory,
  BudgetExpenseItem,
  BudgetSummary,
} from "@/types/event-plan";
import { BudgetDonutChart } from "./BudgetDonutChart";
import { ConfirmModal } from "./ConfirmModal";

interface BudgetOverviewSectionProps {
  categories: BudgetCategory[];
  summary: BudgetSummary;
  guestCount: number;
  onEditAllocationCap: (categoryId: string, rawValue: string) => void;
  onAddExpenseItem: (
    categoryId: string,
    item: {
      name: string;
      quantity: number;
      unitCostInr: number;
      quotationInr: number;
      approvedInr: number;
      actualPaidInr: number;
    }
  ) => void;
  onEditExpenseItem: (
    categoryId: string,
    itemId: string,
    patch: Partial<BudgetExpenseItem>
  ) => void;
  onDeleteExpenseItem: (categoryId: string, itemId: string) => void;
  onAutoFit: () => void;
}

export function BudgetOverviewSection({
  categories,
  summary,
  guestCount,
  onEditAllocationCap,
  onAddExpenseItem,
  onEditExpenseItem,
  onDeleteExpenseItem,
  onAutoFit,
}: BudgetOverviewSectionProps) {
  const [expandedCatIds, setExpandedCatIds] = useState<Record<string, boolean>>(
    () => {
      const initial: Record<string, boolean> = {};
      if (categories[0]) initial[categories[0].id] = true;
      return initial;
    }
  );
  const [newItemDrafts, setNewItemDrafts] = useState<
    Record<
      string,
      {
        name: string;
        quantity: string;
        unitCost: string;
        quotation: string;
        approved: string;
        actualPaid: string;
      }
    >
  >({});

  const [pendingDeleteItem, setPendingDeleteItem] = useState<{
    categoryId: string;
    itemId: string;
    itemName: string;
    categoryName: string;
  } | null>(null);
  const [confirmAutoFitOpen, setConfirmAutoFitOpen] = useState(false);

  const toggleCategory = (catId: string) => {
    setExpandedCatIds((prev) => ({ ...prev, [catId]: !prev[catId] }));
  };

  const getDraft = (catId: string) =>
    newItemDrafts[catId] ?? {
      name: "",
      quantity: "1",
      unitCost: "",
      quotation: "0",
      approved: "0",
      actualPaid: "0",
    };

  const updateDraft = (
    catId: string,
    patch: Partial<ReturnType<typeof getDraft>>
  ) => {
    const curr = getDraft(catId);
    setNewItemDrafts((prev) => ({
      ...prev,
      [catId]: { ...curr, ...patch },
    }));
  };

  const handleAddSubmit = (e: React.FormEvent, catId: string) => {
    e.preventDefault();
    const d = getDraft(catId);
    if (!d.name.trim()) return;
    onAddExpenseItem(catId, {
      name: d.name.trim(),
      quantity: Math.max(1, Math.round(Number(d.quantity) || 1)),
      unitCostInr: Math.max(0, Math.round(Number(d.unitCost) || 0)),
      quotationInr: Math.max(0, Math.round(Number(d.quotation) || 0)),
      approvedInr: Math.max(0, Math.round(Number(d.approved) || 0)),
      actualPaidInr: Math.max(0, Math.round(Number(d.actualPaid) || 0)),
    });
    setNewItemDrafts((prev) => ({
      ...prev,
      [catId]: {
        name: "",
        quantity: "1",
        unitCost: "",
        quotation: "0",
        approved: "0",
        actualPaid: "0",
      },
    }));
  };

  return (
    <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 shadow-xs sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h3 className="text-lg font-bold text-[var(--text-primary)]">
            Budget Overview &amp; Traceable Line Items
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            Every category total reconciles directly from integer line items
            (quantity × unit cost). Allocations, estimates, quotations, approved
            amounts, and actual payments stay distinct.
          </p>
        </div>

        {(summary.isAllocatedOverBudget ||
          summary.isExpenseOverBudget ||
          summary.isActualOverBudget) && (
          <button
            type="button"
            onClick={() => setConfirmAutoFitOpen(true)}
            className="no-print inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#2E47A3] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#233780]"
          >
            <Wand2 className="h-3.5 w-3.5" />
            Auto-Fit Allocations to {formatINR(summary.totalAvailableBudget)}
          </button>
        )}
      </div>

      {/* Distinct Financial Cards */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            1. Total Budget
          </p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[var(--text-primary)]">
            {formatINR(summary.totalAvailableBudget)}
          </p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            {formatINR(summary.availablePerGuestCeiling)}/guest ceiling (
            {guestCount} guests)
          </p>
        </div>

        <div
          className={`rounded-lg border p-4 ${
            summary.isAllocatedOverBudget
              ? "border-[#FCA5A5] bg-[#FEF2F2] dark:border-red-700 dark:bg-red-950/60"
              : "border-[var(--border-default)] bg-[var(--bg-subtle)]"
          }`}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            2. Category Allocations
          </p>
          <p
            className={`mt-1 font-mono text-xl font-bold tabular-nums ${
              summary.isAllocatedOverBudget
                ? "text-[#B91C1C] dark:text-red-300"
                : "text-[var(--text-primary)]"
            }`}
          >
            {formatINR(summary.totalAllocated)}
          </p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            {summary.allocatedPercentage}% planned cap (not spent money)
          </p>
        </div>

        <div
          className={`rounded-lg border p-4 ${
            summary.isExpenseOverBudget
              ? "border-[#FCA5A5] bg-[#FEF2F2] dark:border-red-700 dark:bg-red-950/60"
              : "border-[var(--border-default)] bg-[var(--bg-subtle)]"
          }`}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            3. Projected Expenditure
          </p>
          <p
            className={`mt-1 font-mono text-xl font-bold tabular-nums ${
              summary.isExpenseOverBudget
                ? "text-[#B91C1C] dark:text-red-300"
                : "text-[var(--text-primary)]"
            }`}
          >
            {formatINR(summary.totalEstimatedExpense)}
          </p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Quoted: {formatINR(summary.totalQuotedExpense)} • Approved:{" "}
            {formatINR(summary.totalApprovedExpense)}
          </p>
        </div>

        <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            4. Remaining Projected Funds
          </p>
          <p
            className={`mt-1 font-mono text-xl font-bold tabular-nums ${
              summary.remainingBudget < 0
                ? "text-[#B91C1C] dark:text-red-300"
                : "text-[#166534] dark:text-emerald-300"
            }`}
          >
            {formatINR(summary.remainingBudget)}
          </p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Actual paid: {formatINR(summary.totalActualExpense)} (
            {formatINR(summary.remainingActualBudget)} left)
          </p>
        </div>
      </div>

      {/* Mathematical Reconciliation & Emergency Reserve Explanation */}
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-3.5 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
            <Info className="h-3.5 w-3.5 text-[#2E47A3] dark:text-[#93C5FD]" />
            <span>Mathematical Reconciliation (Integer INR)</span>
            <span
              className={`ml-auto rounded px-1.5 py-0.5 font-mono text-[10px] ${
                summary.isAllocatedOverBudget ||
                summary.isExpenseOverBudget ||
                summary.isActualOverBudget
                  ? "bg-[#FEE2E2] text-[#991B1B] dark:bg-red-950 dark:text-red-200"
                  : summary.isReconciled
                  ? "bg-[#DCFCE7] text-[#14532D] dark:bg-emerald-950 dark:text-emerald-200"
                  : "bg-[#FEF3C7] text-[#92400E] dark:bg-amber-950 dark:text-amber-200"
              }`}
            >
              {summary.isAllocatedOverBudget ||
              summary.isExpenseOverBudget ||
              summary.isActualOverBudget
                ? "Over Cap"
                : summary.isReconciled
                ? "Reconciled"
                : "Check Totals"}
            </span>
          </div>
          <p className="mt-1.5 font-mono text-[11px] leading-relaxed text-[var(--text-secondary)]">
            Allocation Check:{" "}
            {summary.unallocatedFunds >= 0
              ? `${formatINR(summary.totalAllocated)} allocated (incl. reserve) + ${formatINR(summary.unallocatedFunds)} unallocated = ${formatINR(summary.totalAvailableBudget)} total budget.`
              : `${formatINR(summary.totalAllocated)} allocated − ${formatINR(Math.abs(summary.unallocatedFunds))} over cap = ${formatINR(summary.totalAvailableBudget)} total budget.`}
          </p>
          <p className="mt-0.5 font-mono text-[11px] leading-relaxed text-[var(--text-secondary)]">
            Projected Cashflow: {formatINR(summary.totalAvailableBudget)} total −{" "}
            {formatINR(summary.totalEstimatedExpense)} projected ={" "}
            {formatINR(summary.remainingBudget)} remaining (
            {formatINR(summary.projectedPerGuestCost)}/guest).
          </p>
        </div>

        <div
          className={`rounded-lg border p-3.5 text-xs ${
            summary.emergencyReserveAllocated > 0
              ? "border-[#BBF7D0] bg-[#F6FCF8] dark:border-emerald-800 dark:bg-emerald-950/30"
              : "border-[#FCD34D] bg-[#FFFBEB] dark:border-amber-700 dark:bg-amber-950/30"
          }`}
        >
          <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
            <ShieldCheck
              className={`h-3.5 w-3.5 ${
                summary.emergencyReserveAllocated > 0
                  ? "text-[#166534] dark:text-emerald-300"
                  : "text-[#B45309] dark:text-amber-300"
              }`}
            />
            <span>Emergency Reserve Status (Not Double-Counted)</span>
          </div>
          {summary.emergencyReserveAllocated > 0 ? (
            <p className="mt-1.5 leading-relaxed text-[#14532D] dark:text-emerald-200">
              <strong>Earmarked Reserve:</strong>{" "}
              <span className="font-mono font-semibold">
                {formatINR(summary.emergencyReserveAllocated)} (
                {summary.emergencyReservePercentage}%)
              </span>{" "}
              is included inside Category Allocations above as a ring-fenced
              contingency line—separate from unallocated funds (
              <span className="font-mono">
                {formatINR(summary.unallocatedFunds)}
              </span>
              ).
            </p>
          ) : (
            <p className="mt-1.5 leading-relaxed text-[#92400E] dark:text-amber-200">
              <strong>No Earmarked Emergency Reserve:</strong> ₹0 is assigned to
              the Emergency reserve category. Only unallocated funds (
              <span className="font-mono">
                {formatINR(summary.unallocatedFunds)}
              </span>
              ) remain as buffer.
            </p>
          )}
        </div>
      </div>

      {/* Independent Financial Validation Alerts */}
      <div className="mt-3 space-y-2">
        {summary.isAllocatedOverBudget && (
          <div className="flex items-start gap-2 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B] dark:border-red-700 dark:bg-red-950/50 dark:text-red-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <strong>Allocation Overrun:</strong> Category allocations (
              {formatINR(summary.totalAllocated)}) exceed Total Budget (
              {formatINR(summary.totalAvailableBudget)}) by{" "}
              {formatINR(summary.totalAllocated - summary.totalAvailableBudget)}.
            </span>
          </div>
        )}

        {summary.isExpenseOverBudget && (
          <div className="flex items-start gap-2 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B] dark:border-red-700 dark:bg-red-950/50 dark:text-red-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <strong>Over-Budget Warning:</strong> Projected Expenditure (
              {formatINR(summary.totalEstimatedExpense)}) exceeds Total Budget (
              {formatINR(summary.totalAvailableBudget)}) by{" "}
              {formatINR(
                summary.totalEstimatedExpense - summary.totalAvailableBudget
              )}
              .
            </span>
          </div>
        )}

        {summary.isActualOverBudget && (
          <div className="flex items-start gap-2 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B] dark:border-red-700 dark:bg-red-950/50 dark:text-red-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <strong>Actual Payments Overrun:</strong> Recorded actual payments
              ({formatINR(summary.totalActualExpense)}) exceed Total Budget (
              {formatINR(summary.totalAvailableBudget)}).
            </span>
          </div>
        )}

        {!summary.isAllocatedOverBudget &&
          !summary.isExpenseOverBudget &&
          !summary.isActualOverBudget && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#BBF7D0] bg-[#F6FCF8] px-3.5 py-2 text-xs text-[#166534] dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                Financial Validation Passed: Category allocations, estimates, and
                payments fit within {formatINR(summary.totalAvailableBudget)}.
              </span>
              <span className="font-mono text-[11px]">
                Unallocated funds: {formatINR(summary.unallocatedFunds)}
              </span>
            </div>
          )}
      </div>

      {/* Live Donut Chart */}
      <div className="mt-5">
        <BudgetDonutChart categories={categories} summary={summary} />
      </div>

      {/* Category Summary & Line-Item Drilldown */}
      <div className="mt-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-[var(--text-primary)]">
            Category Caps &amp; Traceable Expense Items
          </h4>
          <span className="text-xs text-[var(--text-muted)]">
            Expand any category to add, edit, change quantities, or delete line
            items.
          </span>
        </div>

        {categories.map((cat) => {
          const isOpen = Boolean(expandedCatIds[cat.id]);
          const draft = getDraft(cat.id);
          const categoryOverCap = cat.estimatedExpense > cat.allocatedAmount;

          return (
            <div
              key={cat.id}
              className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]"
            >
              {/* Category Header Row */}
              <div className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => toggleCategory(cat.id)}
                    aria-expanded={isOpen}
                    aria-label={`Toggle expense items for ${cat.category}`}
                    className="no-print inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border-input)] bg-[var(--bg-surface)] px-2 py-1 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    {isOpen ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                    <span>{cat.expenseItems.length} item(s)</span>
                  </button>
                  <div>
                    <p className="text-sm font-bold text-[var(--text-primary)]">
                      {cat.category}{" "}
                      <span className="font-mono text-xs font-normal text-[var(--text-muted)]">
                        ({cat.percentageOfTotal}%)
                      </span>
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {cat.notes}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                      Allocation Cap
                    </label>
                    <div className="relative mt-0.5 w-32">
                      <IndianRupee className="pointer-events-none absolute top-2 left-2 h-3 w-3 text-[var(--text-muted)]" />
                      <input
                        type="number"
                        min={0}
                        step={500}
                        value={cat.allocatedAmount}
                        onChange={(e) =>
                          onEditAllocationCap(cat.id, e.target.value)
                        }
                        aria-label={`${cat.category} allocation cap`}
                        className="w-full rounded border border-[var(--border-input)] bg-[var(--bg-surface)] py-1 pr-2 pl-6 font-mono text-xs tabular-nums text-[var(--text-primary)] focus:border-[#2E47A3] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <span className="block text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                      Estimated
                    </span>
                    <span
                      className={`font-mono text-xs font-bold tabular-nums ${
                        categoryOverCap
                          ? "text-[#B91C1C] dark:text-red-300"
                          : "text-[var(--text-primary)]"
                      }`}
                    >
                      {formatINR(cat.estimatedExpense)}
                    </span>
                  </div>

                  <div>
                    <span className="block text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                      Quoted / Approved
                    </span>
                    <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                      {formatINR(cat.quotedAmount)} /{" "}
                      {formatINR(cat.approvedAmount)}
                    </span>
                  </div>

                  <div>
                    <span className="block text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                      Actual Paid
                    </span>
                    <span className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                      {formatINR(cat.actualExpense)}
                    </span>
                  </div>

                  <div>
                    <span className="block text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                      Cap Buffer
                    </span>
                    <span
                      className={`font-mono text-xs font-bold tabular-nums ${
                        cat.remainingBalance < 0
                          ? "text-[#B91C1C] dark:text-red-300"
                          : "text-[#166534] dark:text-emerald-300"
                      }`}
                    >
                      {formatINR(cat.remainingBalance)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Line Items Table */}
              {isOpen && (
                <div className="border-t border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5">
                  {cat.expenseItems.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      No line items in {cat.category}. Add one below to track
                      quantity, unit cost, quotes, and payments.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[820px] text-left text-xs">
                        <thead>
                          <tr className="border-b border-[var(--border-subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                            <th className="py-2 pr-2">Line Item</th>
                            <th className="py-2 px-2">Qty</th>
                            <th className="py-2 px-2">Unit Cost (₹)</th>
                            <th className="py-2 px-2">Estimate (Qty×Unit)</th>
                            <th className="py-2 px-2">Quotation (₹)</th>
                            <th className="py-2 px-2">Approved (₹)</th>
                            <th className="py-2 px-2">Actual Paid (₹)</th>
                            <th className="py-2 px-2">Stage</th>
                            <th className="no-print py-2 pl-2 text-right">
                              Del
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-subtle)]">
                          {cat.expenseItems.map((ei) => (
                            <tr key={ei.id}>
                              <td className="py-2 pr-2">
                                <input
                                  type="text"
                                  value={ei.name}
                                  onChange={(e) =>
                                    onEditExpenseItem(cat.id, ei.id, {
                                      name: e.target.value,
                                    })
                                  }
                                  aria-label={`Item name for ${ei.name}`}
                                  className="w-44 rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
                                />
                              </td>
                              <td className="py-2 px-2">
                                <input
                                  type="number"
                                  min={1}
                                  step={1}
                                  value={ei.quantity}
                                  onChange={(e) =>
                                    onEditExpenseItem(cat.id, ei.id, {
                                      quantity: Math.max(
                                        1,
                                        Math.round(Number(e.target.value) || 1)
                                      ),
                                    })
                                  }
                                  aria-label={`${ei.name} quantity`}
                                  className="w-16 rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-xs tabular-nums text-[var(--text-primary)]"
                                />
                              </td>
                              <td className="py-2 px-2">
                                <input
                                  type="number"
                                  min={0}
                                  step={100}
                                  value={ei.unitCostInr}
                                  onChange={(e) =>
                                    onEditExpenseItem(cat.id, ei.id, {
                                      unitCostInr: Math.max(
                                        0,
                                        Math.round(Number(e.target.value) || 0)
                                      ),
                                    })
                                  }
                                  aria-label={`${ei.name} unit cost`}
                                  className="w-24 rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-xs tabular-nums text-[var(--text-primary)]"
                                />
                              </td>
                              <td className="py-2 px-2 font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                                {formatINR(ei.estimateInr)}
                              </td>
                              <td className="py-2 px-2">
                                <input
                                  type="number"
                                  min={0}
                                  step={100}
                                  value={ei.quotationInr}
                                  onChange={(e) =>
                                    onEditExpenseItem(cat.id, ei.id, {
                                      quotationInr: Math.max(
                                        0,
                                        Math.round(Number(e.target.value) || 0)
                                      ),
                                    })
                                  }
                                  aria-label={`${ei.name} quotation`}
                                  className="w-24 rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-xs tabular-nums text-[var(--text-primary)]"
                                />
                              </td>
                              <td className="py-2 px-2">
                                <input
                                  type="number"
                                  min={0}
                                  step={100}
                                  value={ei.approvedInr}
                                  onChange={(e) =>
                                    onEditExpenseItem(cat.id, ei.id, {
                                      approvedInr: Math.max(
                                        0,
                                        Math.round(Number(e.target.value) || 0)
                                      ),
                                    })
                                  }
                                  aria-label={`${ei.name} approved amount`}
                                  className="w-24 rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-xs tabular-nums text-[var(--text-primary)]"
                                />
                              </td>
                              <td className="py-2 px-2">
                                <input
                                  type="number"
                                  min={0}
                                  step={100}
                                  value={ei.actualPaidInr}
                                  onChange={(e) =>
                                    onEditExpenseItem(cat.id, ei.id, {
                                      actualPaidInr: Math.max(
                                        0,
                                        Math.round(Number(e.target.value) || 0)
                                      ),
                                    })
                                  }
                                  aria-label={`${ei.name} actual paid`}
                                  className="w-24 rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-xs tabular-nums text-[var(--text-primary)]"
                                />
                              </td>
                              <td className="py-2 px-2">
                                <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                                  {ei.status}
                                </span>
                              </td>
                              <td className="no-print py-2 pl-2 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingDeleteItem({
                                      categoryId: cat.id,
                                      itemId: ei.id,
                                      itemName: ei.name,
                                      categoryName: cat.category,
                                    })
                                  }
                                  aria-label={`Delete ${ei.name}`}
                                  className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:bg-[#FEF2F2] hover:text-[#B91C1C] dark:hover:bg-red-950/50 dark:hover:text-red-300"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Add Budget Item Form */}
                  <form
                    onSubmit={(e) => handleAddSubmit(e, cat.id)}
                    className="no-print mt-3 grid gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5 sm:grid-cols-12"
                  >
                    <input
                      type="text"
                      placeholder={`Add item to ${cat.category}...`}
                      value={draft.name}
                      onChange={(e) =>
                        updateDraft(cat.id, { name: e.target.value })
                      }
                      aria-label={`New item name for ${cat.category}`}
                      className="rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)] sm:col-span-4"
                    />
                    <input
                      type="number"
                      min={1}
                      step={1}
                      placeholder="Qty"
                      value={draft.quantity}
                      onChange={(e) =>
                        updateDraft(cat.id, { quantity: e.target.value })
                      }
                      aria-label={`New item quantity for ${cat.category}`}
                      className="rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-xs text-[var(--text-primary)] sm:col-span-2"
                    />
                    <input
                      type="number"
                      min={0}
                      step={100}
                      placeholder="Unit ₹"
                      value={draft.unitCost}
                      onChange={(e) =>
                        updateDraft(cat.id, { unitCost: e.target.value })
                      }
                      aria-label={`New item unit cost for ${cat.category}`}
                      className="rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-xs text-[var(--text-primary)] sm:col-span-2"
                    />
                    <input
                      type="number"
                      min={0}
                      step={100}
                      placeholder="Paid ₹"
                      value={draft.actualPaid}
                      onChange={(e) =>
                        updateDraft(cat.id, { actualPaid: e.target.value })
                      }
                      aria-label={`New item actual paid for ${cat.category}`}
                      className="rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-xs text-[var(--text-primary)] sm:col-span-2"
                    />
                    <button
                      type="submit"
                      className="inline-flex cursor-pointer items-center justify-center gap-1 rounded bg-[#14181F] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#262D3B] dark:bg-[#F1EFE9] dark:text-[#111317] dark:hover:bg-white sm:col-span-2"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Item
                    </button>
                  </form>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <ConfirmModal
        open={pendingDeleteItem !== null}
        title="Delete Budget Line Item?"
        description={
          pendingDeleteItem
            ? `Remove "${pendingDeleteItem.itemName}" from ${pendingDeleteItem.categoryName}? All category and overall budget totals will immediately recalculate.`
            : ""
        }
        confirmLabel="Delete Item"
        onCancel={() => setPendingDeleteItem(null)}
        onConfirm={() => {
          if (pendingDeleteItem) {
            onDeleteExpenseItem(
              pendingDeleteItem.categoryId,
              pendingDeleteItem.itemId
            );
            setPendingDeleteItem(null);
          }
        }}
      />

      <ConfirmModal
        open={confirmAutoFitOpen}
        title="Auto-Fit Category Allocations?"
        description={`This will proportionally scale all category allocation caps so their total fits strictly within ${formatINR(summary.totalAvailableBudget)}. User-created line items will remain preserved.`}
        confirmLabel="Auto-Fit Allocations"
        danger={false}
        onCancel={() => setConfirmAutoFitOpen(false)}
        onConfirm={() => {
          setConfirmAutoFitOpen(false);
          onAutoFit();
        }}
      />
    </div>
  );
}
