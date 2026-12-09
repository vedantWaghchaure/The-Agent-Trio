"use client";

import { useState } from "react";
import { formatINR } from "@/lib/calculations";
import { BudgetCategory, BudgetSummary } from "@/types/event-plan";

const CATEGORY_COLORS = [
  "#7C3AED", // Venue - Purple
  "#0D9488", // Food - Teal
  "#D97706", // Decoration - Amber
  "#3B82F6", // Equipment & Tech - Indigo/Blue
  "#DB2777", // Marketing - Rose
  "#64748B", // Transportation - Slate
  "#059669", // Entertainment - Emerald
  "#78716C", // Miscellaneous - Warm Gray
  "#DC2626", // Emergency Reserve - Crimson
];

interface BudgetDonutChartProps {
  categories: BudgetCategory[];
  summary: BudgetSummary;
}

export function BudgetDonutChart({
  categories,
  summary,
}: BudgetDonutChartProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const nonZero = categories
    .map((cat, idx) => ({
      ...cat,
      color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
    }))
    .filter((c) => c.allocatedAmount > 0);

  const totalAllocated = Math.max(
    1,
    nonZero.reduce((sum, c) => sum + c.allocatedAmount, 0)
  );

  const radius = 66;
  const strokeWidth = 24;
  const circumference = 2 * Math.PI * radius;

  const segments = nonZero.reduce<
    Array<{
      item: (typeof nonZero)[number];
      dashLength: number;
      dashOffset: number;
    }>
  >((acc, item) => {
    const prevSum = acc.reduce((s, seg) => s + seg.dashLength, 0);
    const share = item.allocatedAmount / totalAllocated;
    const dashLength = share * circumference;
    acc.push({
      item,
      dashLength,
      dashOffset: -prevSum,
    });
    return acc;
  }, []);

  const activeCategory =
    nonZero.find((c) => c.id === hoveredId) ?? null;

  return (
    <div className="grid gap-6 rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)] p-4 sm:grid-cols-12 sm:items-center sm:p-5">
      <div className="flex flex-col items-center justify-center sm:col-span-4">
        <div className="relative h-52 w-52">
          <svg
            viewBox="0 0 180 180"
            className="h-full w-full -rotate-90"
            role="img"
            aria-label="Category-wise budget allocation donut chart"
          >
            <circle
              cx="90"
              cy="90"
              r={radius}
              fill="transparent"
              stroke="var(--border-default)"
              strokeWidth={strokeWidth}
            />
            {segments.map(({ item, dashLength, dashOffset }) => {
              const isHighlighted = hoveredId === item.id;
              return (
                <circle
                  key={item.id}
                  cx="90"
                  cy="90"
                  r={radius}
                  fill="transparent"
                  stroke={item.color}
                  strokeWidth={isHighlighted ? strokeWidth + 4 : strokeWidth}
                  strokeDasharray={`${dashLength} ${circumference}`}
                  strokeDashoffset={dashOffset}
                  className="cursor-pointer transition-all duration-150"
                  onMouseEnter={() => setHoveredId(item.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() =>
                    setHoveredId((prev) => (prev === item.id ? null : item.id))
                  }
                />
              );
            })}
          </svg>

          {/* Donut Center Readout */}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
            {activeCategory ? (
              <>
                <span className="line-clamp-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  {activeCategory.category}
                </span>
                <span className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[var(--text-primary)]">
                  {formatINR(activeCategory.allocatedAmount)}
                </span>
                <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                  {activeCategory.percentageOfTotal}% of budget
                </span>
              </>
            ) : (
              <>
                <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Allocated
                </span>
                <span
                  className={`mt-0.5 font-mono text-sm font-bold tabular-nums ${
                    summary.isAllocatedOverBudget
                      ? "text-[#B91C1C] dark:text-red-300"
                      : "text-[var(--text-primary)]"
                  }`}
                >
                  {formatINR(summary.totalAllocated)}
                </span>
                <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                  {summary.allocatedPercentage}% of cap
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Category Legend with both Actual Amount and Percentage */}
      <div className="grid gap-2 sm:col-span-8 sm:grid-cols-2">
        {categories.map((cat, idx) => {
          const color = CATEGORY_COLORS[idx % CATEGORY_COLORS.length];
          const isHovered = hoveredId === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onMouseEnter={() => setHoveredId(cat.id)}
              onMouseLeave={() => setHoveredId(null)}
              onClick={() =>
                setHoveredId((prev) => (prev === cat.id ? null : cat.id))
              }
              className={`flex cursor-pointer items-center justify-between gap-2.5 rounded-lg border px-3 py-2 text-left text-xs transition ${
                isHovered
                  ? "border-[var(--text-primary)] bg-[var(--bg-surface)] shadow-xs"
                  : "border-[var(--border-default)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)]"
              }`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: color }}
                />
                <span className="truncate font-medium text-[var(--text-primary)]">
                  {cat.category}
                </span>
              </span>
              <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                {formatINR(cat.allocatedAmount)}{" "}
                <span className="font-normal text-[var(--text-muted)]">
                  ({cat.percentageOfTotal}%)
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
