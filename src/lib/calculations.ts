import {
  BUDGET_CATEGORIES,
  BudgetCategory,
  BudgetCategoryInput,
  BudgetExpenseItem,
  BudgetSummary,
  ChangeActor,
  ChangeLogEntry,
  EventInput,
  EventPlanRecord,
  MastermindOutput,
  MastermindTask,
  ReviewIssue,
  ScheduleConflict,
  ScheduleItem,
  WorkhorseOutput,
} from "@/types/event-plan";

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return inrFormatter.format(safe);
}

/**
 * Parses "HH:MM", "H:MM", "9:30 AM", "2:15 PM", etc. into minutes from midnight.
 */
export function parseTimeToMinutes(timeStr: string): number | null {
  const clean = timeStr.trim().toUpperCase();
  const match24 = /^(\d{1,2}):(\d{2})$/.exec(clean);
  if (match24) {
    const hours = Number(match24[1]);
    const mins = Number(match24[2]);
    if (hours >= 0 && hours <= 23 && mins >= 0 && mins <= 59) {
      return hours * 60 + mins;
    }
    return null;
  }

  const match12 = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/.exec(clean);
  if (match12) {
    let hours = Number(match12[1]);
    const mins = Number(match12[2]);
    const period = match12[3];
    if (hours < 1 || hours > 12 || mins < 0 || mins > 59) {
      return null;
    }
    if (period === "AM" && hours === 12) hours = 0;
    if (period === "PM" && hours !== 12) hours += 12;
    return hours * 60 + mins;
  }

  return null;
}

export function formatMinutesTo24h(minutes: number): string {
  const clamped = ((minutes % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export interface ScheduleBounds {
  absStart: number;
  absEnd: number;
  dayOffset: number;
  endDayOffset: number;
  crossesMidnight: boolean;
}

/**
 * Resolves absolute timeline minutes from Event Day 00:00, supporting multi-day
 * and midnight-crossing activities without silently altering user-entered times.
 */
export function getScheduleAbsoluteBounds(
  item: ScheduleItem
): ScheduleBounds | null {
  const start = parseTimeToMinutes(item.startTime);
  const end = parseTimeToMinutes(item.endTime);
  if (start === null || end === null) return null;

  const dayOffset = Math.max(0, Math.round(item.dayOffset ?? 0));
  const explicitEndDay =
    item.endDayOffset !== undefined
      ? Math.max(dayOffset, Math.round(item.endDayOffset))
      : undefined;

  let endDayOffset = explicitEndDay ?? dayOffset;
  let crossesMidnight = Boolean(item.crossesMidnight);

  if (explicitEndDay !== undefined && explicitEndDay > dayOffset) {
    crossesMidnight = true;
  } else if (item.crossesMidnight && end <= start) {
    endDayOffset = dayOffset + 1;
    crossesMidnight = true;
  }

  const absStart = dayOffset * 1440 + start;
  const absEnd = endDayOffset * 1440 + end;

  return {
    absStart,
    absEnd,
    dayOffset,
    endDayOffset,
    crossesMidnight,
  };
}

function formatScheduleLabel(item: ScheduleItem, bounds: ScheduleBounds): string {
  const startDayTag = bounds.dayOffset > 0 ? `Day +${bounds.dayOffset} ` : "";
  const endDayTag =
    bounds.endDayOffset > bounds.dayOffset
      ? `Day +${bounds.endDayOffset} `
      : "";
  return `${startDayTag}${item.startTime}–${endDayTag}${item.endTime}`;
}

export function sortScheduleChronologically(items: ScheduleItem[]): ScheduleItem[] {
  return [...items].sort((a, b) => {
    const aBounds = getScheduleAbsoluteBounds(a);
    const bBounds = getScheduleAbsoluteBounds(b);
    const aStart = aBounds?.absStart ?? 999999;
    const bStart = bBounds?.absStart ?? 999999;
    if (aStart !== bStart) return aStart - bStart;
    const aEnd = aBounds?.absEnd ?? 999999;
    const bEnd = bBounds?.absEnd ?? 999999;
    return aEnd - bEnd;
  });
}

/**
 * Deterministic application-level conflict detection for single-day, midnight-crossing,
 * and multi-day event schedules.
 */
export function detectScheduleConflicts(items: ScheduleItem[]): ScheduleConflict[] {
  const conflicts: ScheduleConflict[] = [];
  const sorted = sortScheduleChronologically(items);

  for (const item of sorted) {
    const bounds = getScheduleAbsoluteBounds(item);
    if (!bounds) {
      conflicts.push({
        id: `conflict-invalid-${item.id}`,
        type: "invalid-range",
        severity: "High",
        itemIds: [item.id],
        message: `"${item.activity}" has an unrecognized time format (${item.startTime} – ${item.endTime}). Use HH:MM (24h).`,
      });
      continue;
    }

    if (bounds.absEnd <= bounds.absStart) {
      conflicts.push({
        id: `conflict-range-${item.id}`,
        type: "invalid-range",
        severity: "Critical",
        itemIds: [item.id],
        message: `"${item.activity}" ends (${item.endTime}) before or at its start time (${item.startTime}). Enable "Crosses midnight / next day" if it spans past 00:00.`,
      });
    }
  }

  for (let i = 0; i < sorted.length; i++) {
    const curr = sorted[i];
    const currBounds = getScheduleAbsoluteBounds(curr);
    if (!currBounds || currBounds.absEnd <= currBounds.absStart) continue;

    for (let j = i + 1; j < sorted.length; j++) {
      const next = sorted[j];
      const nextBounds = getScheduleAbsoluteBounds(next);
      if (!nextBounds || nextBounds.absEnd <= nextBounds.absStart) continue;

      if (nextBounds.absStart < currBounds.absEnd) {
        const overlapMins =
          Math.min(currBounds.absEnd, nextBounds.absEnd) - nextBounds.absStart;
        conflicts.push({
          id: `conflict-overlap-${curr.id}-${next.id}`,
          type: "overlap",
          severity: overlapMins >= 15 ? "Critical" : "High",
          itemIds: [curr.id, next.id],
          message: `Overlap of ${overlapMins} min between "${curr.activity}" (${formatScheduleLabel(curr, currBounds)}) and "${next.activity}" (${formatScheduleLabel(next, nextBounds)}).`,
        });
      }
    }
  }

  return conflicts;
}

export function normalizeExpenseItem(
  item: Partial<BudgetExpenseItem> & { id: string; categoryId: string; name: string }
): BudgetExpenseItem {
  const quantity = Math.max(1, Math.round(Number(item.quantity ?? 1) || 1));
  const unitCostInr = Math.max(0, Math.round(Number(item.unitCostInr ?? 0) || 0));
  const estimateInr = quantity * unitCostInr;
  const quotationInr = Math.max(0, Math.round(Number(item.quotationInr ?? 0) || 0));
  const approvedInr = Math.max(0, Math.round(Number(item.approvedInr ?? 0) || 0));
  const actualPaidInr = Math.max(0, Math.round(Number(item.actualPaidInr ?? 0) || 0));

  const status: BudgetExpenseItem["status"] =
    actualPaidInr > 0
      ? "Paid"
      : approvedInr > 0
      ? "Approved"
      : quotationInr > 0
      ? "Quoted"
      : item.status ?? "Estimated";

  return {
    id: item.id,
    categoryId: item.categoryId,
    name: item.name.trim() || "Expense line item",
    quantity,
    unitCostInr,
    estimateInr,
    quotationInr,
    approvedInr,
    actualPaidInr,
    status,
    notes: item.notes,
    source: item.source ?? "Workhorse",
    isUserCreated: item.isUserCreated,
    isUserEdited: item.isUserEdited,
  };
}

/**
 * Ensures all 9 standard categories are represented and derives category/summary totals
 * strictly from underlying integer-based BudgetExpenseItem records.
 */
export function normalizeAndCalculateBudget(
  rawCategories: BudgetCategoryInput[],
  totalAvailableBudget: number,
  guestCount: number = 1
): { categories: BudgetCategory[]; summary: BudgetSummary } {
  const safeBudget = Math.max(0, Math.round(totalAvailableBudget));
  const safeGuests = Math.max(1, Math.round(guestCount));
  const byLowerName = new Map<string, BudgetCategoryInput>();

  for (const item of rawCategories) {
    byLowerName.set(item.category.trim().toLowerCase(), item);
  }

  const orderedInputs: BudgetCategoryInput[] = [];
  const usedKeys = new Set<string>();

  for (const stdCat of BUDGET_CATEGORIES) {
    const key = stdCat.toLowerCase();
    const match = byLowerName.get(key);
    usedKeys.add(key);
    if (match) {
      orderedInputs.push({
        id: match.id,
        category: stdCat,
        allocatedAmount: Math.max(0, Math.round(match.allocatedAmount)),
        estimatedExpense: Math.max(0, Math.round(match.estimatedExpense)),
        actualExpense: Math.max(0, Math.round(match.actualExpense ?? 0)),
        quotedAmount: Math.max(0, Math.round(match.quotedAmount ?? 0)),
        approvedAmount: Math.max(0, Math.round(match.approvedAmount ?? 0)),
        expenseItems: match.expenseItems,
        notes: match.notes || "",
        isUserEdited: match.isUserEdited,
      });
    } else {
      orderedInputs.push({
        category: stdCat,
        allocatedAmount: 0,
        estimatedExpense: 0,
        actualExpense: 0,
        quotedAmount: 0,
        approvedAmount: 0,
        expenseItems: [],
        notes: "No allocation assigned",
      });
    }
  }

  for (const item of rawCategories) {
    const key = item.category.trim().toLowerCase();
    if (!usedKeys.has(key)) {
      usedKeys.add(key);
      orderedInputs.push({
        id: item.id,
        category: item.category.trim(),
        allocatedAmount: Math.max(0, Math.round(item.allocatedAmount)),
        estimatedExpense: Math.max(0, Math.round(item.estimatedExpense)),
        actualExpense: Math.max(0, Math.round(item.actualExpense ?? 0)),
        quotedAmount: Math.max(0, Math.round(item.quotedAmount ?? 0)),
        approvedAmount: Math.max(0, Math.round(item.approvedAmount ?? 0)),
        expenseItems: item.expenseItems,
        notes: item.notes || "",
        isUserEdited: item.isUserEdited,
      });
    }
  }

  let totalAllocated = 0;
  let totalEstimatedExpense = 0;
  let totalQuotedExpense = 0;
  let totalApprovedExpense = 0;
  let totalActualExpense = 0;

  const categories: BudgetCategory[] = orderedInputs.map((item, idx) => {
    const catId = item.id || `budget-${idx + 1}`;
    const allocatedAmount = Math.max(0, Math.round(item.allocatedAmount));

    let normalizedItems: BudgetExpenseItem[];
    if (Array.isArray(item.expenseItems)) {
      normalizedItems = item.expenseItems.map((ei, eiIdx) =>
        normalizeExpenseItem({
          ...ei,
          id: ei.id || `${catId}-item-${eiIdx + 1}`,
          categoryId: catId,
          name: ei.name || `${item.category} baseline`,
        })
      );
    } else {
      const legacyEst = Math.max(0, Math.round(item.estimatedExpense));
      const legacyAct = Math.max(0, Math.round(item.actualExpense ?? 0));
      const legacyQuoted = Math.max(0, Math.round(item.quotedAmount ?? 0));
      const legacyApproved = Math.max(0, Math.round(item.approvedAmount ?? 0));
      normalizedItems =
        legacyEst > 0 || legacyAct > 0 || legacyQuoted > 0 || legacyApproved > 0
          ? [
              normalizeExpenseItem({
                id: `${catId}-item-1`,
                categoryId: catId,
                name: `${item.category} baseline estimate`,
                quantity: 1,
                unitCostInr: legacyEst,
                quotationInr: legacyQuoted,
                approvedInr: legacyApproved,
                actualPaidInr: legacyAct,
                source: "Workhorse",
                notes: item.notes,
              }),
            ]
          : [];
    }

    const estimatedExpense = normalizedItems.reduce(
      (s, ei) => s + ei.estimateInr,
      0
    );
    const quotedAmount = normalizedItems.reduce(
      (s, ei) => s + ei.quotationInr,
      0
    );
    const approvedAmount = normalizedItems.reduce(
      (s, ei) => s + ei.approvedInr,
      0
    );
    const actualExpense = normalizedItems.reduce(
      (s, ei) => s + ei.actualPaidInr,
      0
    );

    totalAllocated += allocatedAmount;
    totalEstimatedExpense += estimatedExpense;
    totalQuotedExpense += quotedAmount;
    totalApprovedExpense += approvedAmount;
    totalActualExpense += actualExpense;

    const percentageOfTotal =
      safeBudget > 0
        ? Math.round((allocatedAmount / safeBudget) * 1000) / 10
        : 0;

    return {
      id: catId,
      category: item.category,
      allocatedAmount,
      percentageOfTotal,
      estimatedExpense,
      quotedAmount,
      approvedAmount,
      actualExpense,
      remainingBalance: allocatedAmount - estimatedExpense,
      expenseItems: normalizedItems,
      notes: item.notes,
      isUserEdited: item.isUserEdited,
    };
  });

  const remainingBudget = safeBudget - totalEstimatedExpense;
  const remainingActualBudget = safeBudget - totalActualExpense;
  const unallocatedFunds = safeBudget - totalAllocated;
  const isAllocatedOverBudget = totalAllocated > safeBudget;
  const isExpenseOverBudget = totalEstimatedExpense > safeBudget;
  const isActualOverBudget = totalActualExpense > safeBudget;
  const overBudgetAmount = Math.max(
    0,
    totalAllocated - safeBudget,
    totalEstimatedExpense - safeBudget,
    totalActualExpense - safeBudget
  );

  const emergencyCat = categories.find(
    (c) => c.category.toLowerCase() === "emergency reserve"
  );
  const emergencyReserveAllocated = emergencyCat?.allocatedAmount ?? 0;
  const emergencyReservePercentage =
    safeBudget > 0
      ? Math.round((emergencyReserveAllocated / safeBudget) * 1000) / 10
      : 0;

  const sumAllocatedCheck = categories.reduce(
    (sum, c) => sum + c.allocatedAmount,
    0
  );
  const sumExpenseCheck = categories.reduce(
    (sum, c) => sum + c.estimatedExpense,
    0
  );
  const sumActualCheck = categories.reduce(
    (sum, c) => sum + c.actualExpense,
    0
  );
  const isReconciled =
    sumAllocatedCheck === totalAllocated &&
    sumExpenseCheck === totalEstimatedExpense &&
    sumActualCheck === totalActualExpense &&
    safeBudget - totalEstimatedExpense === remainingBudget &&
    safeBudget - totalAllocated === unallocatedFunds &&
    safeBudget - totalActualExpense === remainingActualBudget;

  return {
    categories,
    summary: {
      totalAvailableBudget: safeBudget,
      totalAllocated,
      totalEstimatedExpense,
      totalQuotedExpense,
      totalApprovedExpense,
      totalActualExpense,
      hasActualExpenses: totalActualExpense > 0,
      remainingBudget,
      remainingActualBudget,
      unallocatedFunds,
      allocatedPercentage:
        safeBudget > 0 ? Math.round((totalAllocated / safeBudget) * 1000) / 10 : 0,
      emergencyReserveAllocated,
      emergencyReservePercentage,
      projectedPerGuestCost: Math.round(totalEstimatedExpense / safeGuests),
      availablePerGuestCeiling: Math.round(safeBudget / safeGuests),
      isAllocatedOverBudget,
      isExpenseOverBudget,
      isActualOverBudget,
      overBudgetAmount,
      isReconciled,
    },
  };
}

/**
 * Proportionally scales category allocation caps (and baseline non-user items) so they fit
 * strictly within the organizer's total budget using integer rupee math.
 */
export function rebalanceBudgetToTarget(
  categories: BudgetCategory[],
  totalAvailableBudget: number,
  guestCount: number = 1
): { categories: BudgetCategory[]; summary: BudgetSummary } {
  const safeTarget = Math.max(1, Math.round(totalAvailableBudget));
  const currentTotal = categories.reduce((sum, c) => sum + c.allocatedAmount, 0);

  if (currentTotal <= 0) {
    return normalizeAndCalculateBudget(categories, safeTarget, guestCount);
  }

  const ratio = safeTarget / currentTotal;
  let runningAllocated = 0;

  const adjusted: BudgetCategoryInput[] = categories.map((cat, idx) => {
    const isLast = idx === categories.length - 1;
    const scaledAlloc = isLast
      ? Math.max(0, safeTarget - runningAllocated)
      : Math.max(0, Math.round(cat.allocatedAmount * ratio));
    runningAllocated += scaledAlloc;

    const expenseRatio =
      cat.allocatedAmount > 0
        ? Math.min(1, cat.estimatedExpense / cat.allocatedAmount)
        : 0.92;
    const targetExpense = Math.min(
      scaledAlloc,
      Math.max(0, Math.round(scaledAlloc * expenseRatio))
    );

    const hasUserItems = cat.expenseItems.some(
      (ei) => ei.isUserCreated || ei.isUserEdited
    );

    const nextItems: BudgetExpenseItem[] = hasUserItems
      ? cat.expenseItems
      : cat.expenseItems.length > 0
      ? [
          normalizeExpenseItem({
            ...cat.expenseItems[0],
            quantity: 1,
            unitCostInr: targetExpense,
          }),
        ]
      : [];

    return {
      id: cat.id,
      category: cat.category,
      allocatedAmount: scaledAlloc,
      estimatedExpense: targetExpense,
      expenseItems: nextItems,
      notes: cat.notes,
      isUserEdited: cat.isUserEdited,
    };
  });

  return normalizeAndCalculateBudget(adjusted, safeTarget, guestCount);
}

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getDaysUntilEvent(eventDate: string): number {
  const [year, month, day] = eventDate.split("-").map(Number);
  const target = Date.UTC(year, month - 1, day);
  const now = new Date();
  const today = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  );
  return Math.max(0, Math.round((target - today) / (1000 * 60 * 60 * 24)));
}

export function addDaysToIsoDate(isoDate: string, deltaDays: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export type TaskTemporalStatus = "completed" | "overdue" | "upcoming";

export function getTaskTemporalStatus(
  deadlineIso: string,
  completed: boolean,
  todayIso: string = getTodayIsoDate()
): TaskTemporalStatus {
  if (completed) return "completed";
  if (/^\d{4}-\d{2}-\d{2}$/.test(deadlineIso) && deadlineIso < todayIso) {
    return "overdue";
  }
  return "upcoming";
}

export interface TaskDependencyIssue {
  id: string;
  taskId: string;
  type:
    | "dependency-order"
    | "missing-dependency"
    | "circular-dependency"
    | "unrealistic-deadline";
  severity: "Critical" | "High" | "Medium";
  message: string;
}

/**
 * Detects circular dependencies across Mastermind tasks using 3-color DFS.
 */
export function detectCircularDependencies(
  tasks: MastermindTask[]
): TaskDependencyIssue[] {
  const issues: TaskDependencyIssue[] = [];
  const taskById = new Map(tasks.map((t) => [t.id, t]));
  const state = new Map<string, "unvisited" | "visiting" | "visited">();
  const reportedCycles = new Set<string>();

  const dfs = (id: string, stack: string[]) => {
    state.set(id, "visiting");
    const task = taskById.get(id);
    if (!task) {
      state.set(id, "visited");
      return;
    }

    for (const depId of task.dependencies) {
      if (!taskById.has(depId)) continue;
      const depState = state.get(depId) ?? "unvisited";
      if (depState === "visiting") {
        const idx = stack.indexOf(depId);
        const cyclePath = [...stack.slice(idx), depId].join(" → ");
        const sig = [...stack.slice(idx)].sort().join(",");
        if (!reportedCycles.has(sig)) {
          reportedCycles.add(sig);
          issues.push({
            id: `dep-cycle-${sig}`,
            taskId: id,
            type: "circular-dependency",
            severity: "Critical",
            message: `Circular task dependency detected: ${cyclePath}. Tasks cannot depend on one another in a loop.`,
          });
        }
      } else if (depState === "unvisited") {
        dfs(depId, [...stack, depId]);
      }
    }

    state.set(id, "visited");
  };

  for (const task of tasks) {
    if ((state.get(task.id) ?? "unvisited") === "unvisited") {
      dfs(task.id, [task.id]);
    }
  }

  return issues;
}

/**
 * Validates Mastermind task dependency ordering, cycles, and realistic deadline bounds.
 */
export function validateTaskDependenciesAndDeadlines(
  tasks: MastermindTask[],
  eventDate: string,
  todayIso: string = getTodayIsoDate()
): TaskDependencyIssue[] {
  const issues: TaskDependencyIssue[] = [...detectCircularDependencies(tasks)];
  const taskById = new Map(tasks.map((t) => [t.id, t]));
  const daysUntilEvent = getDaysUntilEvent(eventDate);

  for (const task of tasks) {
    if (!task.completed && task.suggestedDeadline < todayIso) {
      issues.push({
        id: `dep-overdue-${task.id}`,
        taskId: task.id,
        type: "unrealistic-deadline",
        severity: task.priority === "Critical" ? "Critical" : "High",
        message: `Task "${task.title}" (${task.id}) deadline ${task.suggestedDeadline} is in the past (overdue).`,
      });
    }

    if (
      task.suggestedDeadline > eventDate &&
      !task.stage.toLowerCase().includes("wrap") &&
      !task.title.toLowerCase().includes("settlement")
    ) {
      issues.push({
        id: `dep-after-event-${task.id}`,
        taskId: task.id,
        type: "unrealistic-deadline",
        severity: "High",
        message: `Task "${task.title}" (${task.id}) deadline ${task.suggestedDeadline} falls after the event date (${eventDate}).`,
      });
    }

    if (
      daysUntilEvent <= 3 &&
      task.priority === "Critical" &&
      task.dependencies.length > 0
    ) {
      issues.push({
        id: `dep-tight-${task.id}`,
        taskId: task.id,
        type: "unrealistic-deadline",
        severity: "Medium",
        message: `Only ${daysUntilEvent} day(s) left before event: critical task "${task.title}" has chained dependencies (${task.dependencies.join(", ")}) requiring immediate parallel execution.`,
      });
    }

    for (const depId of task.dependencies) {
      const prereq = taskById.get(depId);
      if (!prereq) {
        issues.push({
          id: `dep-missing-${task.id}-${depId}`,
          taskId: task.id,
          type: "missing-dependency",
          severity: "Medium",
          message: `Task "${task.title}" (${task.id}) references missing prerequisite "${depId}".`,
        });
        continue;
      }

      if (task.suggestedDeadline < prereq.suggestedDeadline) {
        issues.push({
          id: `dep-order-${task.id}-${depId}`,
          taskId: task.id,
          type: "dependency-order",
          severity: "High",
          message: `Dependency conflict: "${task.title}" (${task.suggestedDeadline}) is scheduled earlier than prerequisite "${prereq.title}" (${prereq.suggestedDeadline}).`,
        });
      }
    }
  }

  return issues;
}

/**
 * Repairs any out-of-order Mastermind task deadlines so dependent tasks never precede prerequisites.
 */
export function enforceMonotonicTaskDeadlines(
  tasks: MastermindTask[],
  eventDate: string,
  todayIso: string = getTodayIsoDate()
): MastermindTask[] {
  const byId = new Map<string, MastermindTask>();
  const cloned = tasks.map((t) => ({ ...t }));
  for (const t of cloned) {
    byId.set(t.id, t);
  }

  for (let pass = 0; pass < cloned.length; pass++) {
    for (const task of cloned) {
      if (task.suggestedDeadline < todayIso) {
        task.suggestedDeadline = todayIso;
      }
      if (task.suggestedDeadline > eventDate) {
        task.suggestedDeadline = eventDate;
      }
      for (const depId of task.dependencies) {
        const prereq = byId.get(depId);
        if (prereq && task.suggestedDeadline < prereq.suggestedDeadline) {
          task.suggestedDeadline = prereq.suggestedDeadline;
        }
      }
    }
  }

  return cloned;
}

export interface EventAssumptionAnalysis {
  daysUntilEvent: number;
  isCompressedTimeline: boolean;
  isInsufficientPrepTime: boolean;
  isUnusualDuration: boolean;
  isHighGuestCount: boolean;
  isMissingVenueInfo: boolean;
  warnings: Array<{
    id: string;
    title: string;
    message: string;
    severity: "High" | "Medium";
  }>;
  bookingDisclaimer: string;
}

export function analyzeEventAssumptions(input: EventInput): EventAssumptionAnalysis {
  const daysUntilEvent = getDaysUntilEvent(input.eventDate);
  const isCompressedTimeline = daysUntilEvent <= 14;
  const isInsufficientPrepTime =
    daysUntilEvent <= 3 || (daysUntilEvent <= 7 && input.guestCount >= 150);
  const isUnusualDuration =
    input.durationHours !== undefined &&
    (input.durationHours < 2 || input.durationHours > 12);
  const isHighGuestCount = input.guestCount >= 300;
  const isMissingVenueInfo = !input.venueInfo?.trim();

  const warnings: EventAssumptionAnalysis["warnings"] = [];

  if (isInsufficientPrepTime) {
    warnings.push({
      id: "assume-insufficient-prep",
      title: "Insufficient Preparation Lead Time",
      severity: "High",
      message: `Only ${daysUntilEvent} day(s) remain until ${input.eventDate} for ${input.guestCount} guests. Immediate parallel vendor outreach and contingency holds are required.`,
    });
  } else if (isCompressedTimeline) {
    warnings.push({
      id: "assume-compressed-window",
      title: "Compressed Planning Timeline",
      severity: "Medium",
      message: `${daysUntilEvent} day(s) remain until ${input.eventDate}. Standard 2–4 week vendor lead times are compressed into parallel execution.`,
    });
  }

  if (isMissingVenueInfo) {
    warnings.push({
      id: "assume-missing-venue",
      title: "Missing Venue Information",
      severity: "Medium",
      message:
        "No venue name, capacity, or indoor/outdoor specification was provided. Power load, acoustics, parking, and weather contingencies remain unverified assumptions.",
    });
  }

  if (isUnusualDuration && input.durationHours !== undefined) {
    warnings.push({
      id: "assume-unusual-duration",
      title:
        input.durationHours < 2
          ? "Unusually Short Event Duration"
          : "Unusually Long Multi-Shift Event Duration",
      severity: "Medium",
      message:
        input.durationHours < 2
          ? `Specified duration (${input.durationHours}h) leaves very tight arrival, program, and catering turnover margins.`
          : `Specified duration (${input.durationHours}h) exceeds 12 hours and requires volunteer shift rotation, multiple meal cycles, and sustained power/security coverage.`,
    });
  }

  if (isHighGuestCount) {
    warnings.push({
      id: "assume-high-guest-count",
      title: "Unusually High Guest Count Logistics",
      severity: input.guestCount >= 500 ? "High" : "Medium",
      message: `${input.guestCount} guests requires staggered buffet counters, multi-lane QR check-in, crowd marshals, parking/washroom capacity checks, and local noise/safety clearances.`,
    });
  }

  return {
    daysUntilEvent,
    isCompressedTimeline,
    isInsufficientPrepTime,
    isUnusualDuration,
    isHighGuestCount,
    isMissingVenueInfo,
    warnings,
    bookingDisclaimer:
      "Unconfirmed planning baseline: no vendor quotations, venue availability, equipment reservations, or confirmed bookings exist. All INR figures are estimates only.",
  };
}

/**
 * Deterministic verification rules run alongside Devil's Advocate so math/time/safety
 * flaws are never missed even if an LLM overlooks them.
 */
export function runDeterministicAudit(
  input: EventInput,
  mastermind: MastermindOutput,
  workhorse: WorkhorseOutput,
  budgetSummary: BudgetSummary,
  conflicts: ScheduleConflict[]
): ReviewIssue[] {
  const issues: ReviewIssue[] = [];
  const assumptions = analyzeEventAssumptions(input);
  const depIssues = validateTaskDependenciesAndDeadlines(
    mastermind.tasks,
    input.eventDate
  );

  if (budgetSummary.isAllocatedOverBudget || budgetSummary.isExpenseOverBudget) {
    issues.push({
      id: "det-budget-overrun",
      title: "Budget Allocation Exceeds Total Available Funds",
      severity: "Critical",
      category: "Budget",
      explanation: `Category allocations (${formatINR(budgetSummary.totalAllocated)}) or projected expenditure (${formatINR(budgetSummary.totalEstimatedExpense)}) exceed the total budget of ${formatINR(input.totalBudgetInr)} by ${formatINR(budgetSummary.overBudgetAmount)}.`,
      suggestedSolution:
        "Reduce non-essential category allocations (decoration, marketing, entertainment) or scale back venue/catering tier so total allocation stays strictly within budget.",
      affectedTasks: ["budget-allocation"],
      status: "Open",
    });
  }

  for (const conflict of conflicts) {
    issues.push({
      id: `det-${conflict.id}`,
      title:
        conflict.type === "overlap"
          ? "Schedule Time Overlap Detected"
          : "Invalid Schedule Time Range",
      severity: conflict.severity,
      category: "Schedule",
      explanation: conflict.message,
      suggestedSolution:
        "Adjust start/end timestamps to eliminate overlapping sessions and include at least a 10–15 minute transition buffer.",
      affectedTasks: conflict.itemIds,
      status: "Open",
    });
  }

  for (const dep of depIssues) {
    if (dep.type === "circular-dependency") {
      issues.push({
        id: `det-${dep.id}`,
        title: "Circular Task Dependency Detected",
        severity: "Critical",
        category: "Logistics",
        explanation: dep.message,
        suggestedSolution:
          "Break the dependency cycle so every task depends only on earlier milestones.",
        affectedTasks: [dep.taskId],
        status: "Open",
      });
    } else if (
      dep.type === "dependency-order" ||
      dep.type === "missing-dependency"
    ) {
      issues.push({
        id: `det-${dep.id}`,
        title: "Task Dependency Ordering Issue",
        severity: dep.severity,
        category: "Logistics",
        explanation: dep.message,
        suggestedSolution:
          "Adjust dependent task deadline to fall on or after its prerequisite deadline.",
        affectedTasks: [dep.taskId],
        status: "Open",
      });
    } else if (dep.type === "unrealistic-deadline") {
      issues.push({
        id: `det-${dep.id}`,
        title: "Unrealistic or Past-Due Task Deadline",
        severity: dep.severity,
        category: "Logistics",
        explanation: dep.message,
        suggestedSolution:
          "Reschedule task within today-to-event bounds or split into parallel workstreams.",
        affectedTasks: [dep.taskId],
        status: "Open",
      });
    }
  }

  const emergencyCat = workhorse.budget.find(
    (b) => b.category.toLowerCase() === "emergency reserve"
  );
  const emergencyAmount = emergencyCat?.allocatedAmount ?? 0;
  const minEmergency = Math.round(input.totalBudgetInr * 0.05);
  if (emergencyAmount < minEmergency) {
    issues.push({
      id: "det-emergency-reserve",
      title: "Insufficient Earmarked Emergency Reserve",
      severity: "High",
      category: "Budget",
      explanation: `Earmarked Emergency reserve is ${formatINR(emergencyAmount)}, below the recommended 5% minimum (${formatINR(minEmergency)}) for unexpected vendor surcharges or last-minute rentals.`,
      suggestedSolution: `Earmark at least ${formatINR(minEmergency)} into Emergency reserve while preserving the overall ${formatINR(input.totalBudgetInr)} total budget.`,
      affectedTasks: ["budget-emergency"],
      status: "Open",
    });
  }

  const foodSkipped =
    input.foodPreferences?.toLowerCase().includes("no food") ||
    input.foodPreferences?.toLowerCase().includes("none");
  const foodCat = workhorse.budget.find((b) =>
    b.category.toLowerCase().includes("food")
  );
  const perGuestFood =
    input.guestCount > 0 ? (foodCat?.allocatedAmount ?? 0) / input.guestCount : 0;

  if (!foodSkipped && perGuestFood > 0 && perGuestFood < 150) {
    issues.push({
      id: "det-catering-per-guest",
      title: "Unrealistic Per-Guest Catering Allocation",
      severity: input.totalBudgetInr / input.guestCount < 350 ? "Critical" : "High",
      category: "Feasibility",
      explanation: `Food allocation averages ${formatINR(perGuestFood)} per guest for ${input.guestCount} guests, below realistic INR catering baselines (typically ₹180–₹450/guest for snacks/meals).`,
      suggestedSolution:
        "Switch catering to curated high-tea/snack boxes, reduce secondary categories, or increase total budget / cap guest count.",
      affectedTasks: ["catering", "budget-food"],
      status: "Open",
    });
  }

  if (
    input.totalBudgetInr / input.guestCount < 250 &&
    ["Wedding", "Conference", "College Fest"].includes(input.eventType)
  ) {
    issues.push({
      id: "det-overall-per-guest-feasibility",
      title: "Total Budget Tight Relative to Guest Count & Event Type",
      severity: "Critical",
      category: "Feasibility",
      explanation: `Total budget averages only ${formatINR(input.totalBudgetInr / input.guestCount)} per guest across ${input.guestCount} guests for a ${input.eventType}, leaving almost no margin for venue, AV, and food simultaneously.`,
      suggestedSolution:
        "Either secure institutional/venue sponsorship, cap guest count, or increase total INR budget to sustain core venue + catering + AV costs.",
      affectedTasks: ["budget-overall"],
      status: "Open",
    });
  }

  if (workhorse.resourceRequirements.length < 2) {
    issues.push({
      id: "det-missing-resources",
      title: "Missing Critical Resource Requirements",
      severity: "High",
      category: "Logistics",
      explanation:
        "Workhorse listed fewer than 2 core resource requirements, leaving AV, seating, power backup, and check-in equipment unspecified.",
      suggestedSolution:
        "Enumerate explicit AV, power backup, registration, and safety equipment requirements before event day.",
      affectedTasks: ["resources"],
      status: "Open",
    });
  }

  const checklistText = workhorse.checklist
    .map((c) => `${c.title} ${c.description}`.toLowerCase())
    .join(" ");

  if (
    input.guestCount >= 100 &&
    !checklistText.includes("first aid") &&
    !checklistText.includes("medical") &&
    !checklistText.includes("emergency")
  ) {
    issues.push({
      id: "det-safety-first-aid",
      title: "Missing Crowd Safety & First-Aid Readiness",
      severity: "High",
      category: "Safety",
      explanation: `For ${input.guestCount} attendees, no dedicated first-aid kit, emergency exit check, or crowd marshal task appears in the checklist.`,
      suggestedSolution:
        "Add an Event Day & One-Day-Before checklist item for first-aid kit, fire exit clearance, and volunteer crowd marshals.",
      affectedTasks: ["checklist-safety"],
      status: "Open",
    });
  }

  if (
    ["Conference", "Seminar", "Workshop", "College Fest"].includes(
      input.eventType
    ) &&
    !checklistText.includes("soundcheck") &&
    !checklistText.includes("av") &&
    !checklistText.includes("microphone") &&
    !checklistText.includes("projector")
  ) {
    issues.push({
      id: "det-missing-av-check",
      title: "Missing Pre-Event AV & Technical Rehearsal",
      severity: "High",
      category: "Logistics",
      explanation: `${input.eventType} schedules rely heavily on microphones, projection, and power stability, yet no explicit AV dry-run task is scheduled.`,
      suggestedSolution:
        "Add a 30–45 minute pre-doors AV & mic testing slot and corresponding One-Day-Before checklist verification.",
      affectedTasks: ["checklist-av", "schedule-av"],
      status: "Open",
    });
  }

  if (assumptions.daysUntilEvent <= 5 && input.guestCount >= 100) {
    issues.push({
      id: "det-compressed-timeline",
      title: "Highly Compressed Preparation Window",
      severity: "High",
      category: "Logistics",
      explanation: `Only ${assumptions.daysUntilEvent} day(s) remain until ${input.eventDate} for an event with ${input.guestCount} guests. Multi-week vendor lead times must be compressed into immediate parallel execution.`,
      suggestedSolution:
        "Prioritize immediate venue/catering shortlisting today and assign parallel leads for AV, guest invites, and day-of logistics.",
      affectedTasks: ["timeline-compression"],
      status: "Open",
    });
  }

  if (assumptions.isMissingVenueInfo) {
    issues.push({
      id: "det-missing-venue-info",
      title: "Venue Information Unspecified",
      severity: "Medium",
      category: "Logistics",
      explanation:
        "No venue details were supplied by the organizer; seating capacity, power backup, and weather protection remain assumed.",
      suggestedSolution:
        "Enter venue details or confirm hall/lawn specs before locking AV and catering layouts.",
      affectedTasks: ["task-2"],
      status: "Open",
    });
  }

  if (assumptions.isUnusualDuration && input.durationHours !== undefined) {
    issues.push({
      id: "det-unusual-duration",
      title:
        input.durationHours > 12
          ? "Extended Duration Requires Multi-Shift & Meal Coverage"
          : "Very Short Event Duration Leaves Tight Turnover Margin",
      severity: "Medium",
      category: "Logistics",
      explanation:
        input.durationHours > 12
          ? `Event duration (${input.durationHours}h) exceeds 12 hours, requiring volunteer shift rotation, multiple refreshment/meal rounds, and overnight power/security checks.`
          : `Event duration (${input.durationHours}h) is under 2 hours, leaving minimal buffer for guest arrival and AV setup.`,
      suggestedSolution:
        input.durationHours > 12
          ? "Assign staggered volunteer shifts and confirm extended venue/generator hours in writing."
          : "Pre-stage registration and AV checks 45 minutes before doors open.",
      affectedTasks: ["schedule-duration"],
      status: "Open",
    });
  }

  return issues;
}

export function createChangeLogEntry(params: {
  actor: ChangeActor;
  section: ChangeLogEntry["section"];
  action: string;
  previousValue?: string;
  updatedValue?: string;
}): ChangeLogEntry {
  return {
    id: `chg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    actor: params.actor,
    section: params.section,
    action: params.action,
    previousValue: params.previousValue,
    updatedValue: params.updatedValue,
  };
}

/**
 * Single Source of Truth reconciler: recomputes schedule ordering, conflicts,
 * category totals from line items, and summary figures on any EventPlanRecord.
 */
export function reconcileEventPlan(plan: EventPlanRecord): EventPlanRecord {
  const tz = plan.timezone || "Asia/Kolkata";
  const sortedSchedule = sortScheduleChronologically(
    plan.schedule.map((s) => ({ ...s, timezone: s.timezone || tz }))
  );
  const scheduleConflicts = detectScheduleConflicts(sortedSchedule);
  const budgetCalc = normalizeAndCalculateBudget(
    plan.budget,
    plan.input.totalBudgetInr,
    plan.input.guestCount
  );

  return {
    ...plan,
    timezone: tz,
    schedule: sortedSchedule,
    scheduleConflicts,
    budget: budgetCalc.categories,
    budgetSummary: budgetCalc.summary,
  };
}

/**
 * Merges a newly regenerated AI plan into the user's current plan while preserving
 * all manual schedule edits, user-added/edited budget line items & caps, and
 * user-added checklist tasks / completion states.
 */
export function mergePlanPreservingManualEdits(
  currentPlan: EventPlanRecord,
  regeneratedPlan: EventPlanRecord
): EventPlanRecord {
  // 1. Preserve manual schedule items & edits without shifting user timestamps
  const preservedScheduleIds = new Set<string>();
  const manualSchedule = currentPlan.schedule.filter(
    (s) => s.isUserCreated || s.isUserEdited
  );
  for (const s of manualSchedule) preservedScheduleIds.add(s.id);

  const mergedSchedule = [
    ...regeneratedPlan.schedule.filter((s) => !preservedScheduleIds.has(s.id)),
    ...manualSchedule,
  ];

  // 2. Preserve user-edited budget category caps & user-created/edited expense items
  const currentCatByName = new Map(
    currentPlan.budget.map((c) => [c.category.toLowerCase(), c])
  );
  const mergedBudget: BudgetCategoryInput[] = regeneratedPlan.budget.map(
    (newCat) => {
      const oldCat = currentCatByName.get(newCat.category.toLowerCase());
      if (!oldCat) return newCat;

      const userItems = oldCat.expenseItems.filter(
        (ei) => ei.isUserCreated || ei.isUserEdited
      );
      const userItemIds = new Set(userItems.map((u) => u.id));
      const combinedItems = [
        ...newCat.expenseItems.filter((ei) => !userItemIds.has(ei.id)),
        ...userItems,
      ];

      return {
        ...newCat,
        allocatedAmount: oldCat.isUserEdited
          ? oldCat.allocatedAmount
          : newCat.allocatedAmount,
        isUserEdited: oldCat.isUserEdited,
        expenseItems: combinedItems,
      };
    }
  );

  // 3. Preserve checklist completion state & user-created checklist tasks
  const completedByIdOrTitle = new Set<string>();
  for (const c of currentPlan.checklist) {
    if (c.completed) {
      completedByIdOrTitle.add(c.id);
      completedByIdOrTitle.add(c.title.trim().toLowerCase());
    }
  }
  const userChecklistItems = currentPlan.checklist.filter(
    (c) => c.isUserCreated
  );
  const userChecklistIds = new Set(userChecklistItems.map((u) => u.id));
  const mergedChecklist = [
    ...regeneratedPlan.checklist
      .filter((c) => !userChecklistIds.has(c.id))
      .map((c) => ({
        ...c,
        completed:
          completedByIdOrTitle.has(c.id) ||
          completedByIdOrTitle.has(c.title.trim().toLowerCase()),
      })),
    ...userChecklistItems,
  ];

  // 4. Preserve Mastermind task completions
  const completedMastermindIds = new Set(
    currentPlan.mastermind.tasks
      .filter((t) => t.completed)
      .map((t) => t.id)
  );
  const mergedMastermind = {
    ...regeneratedPlan.mastermind,
    tasks: regeneratedPlan.mastermind.tasks.map((t) => ({
      ...t,
      completed: completedMastermindIds.has(t.id),
    })),
  };

  const changeEntry = createChangeLogEntry({
    actor: "User",
    section: "Regeneration",
    action: "Accepted regenerated AI plan while preserving manual edits",
    previousValue: `${currentPlan.orchestrationStatus} (${currentPlan.schedule.length} slots, ${formatINR(currentPlan.budgetSummary.totalEstimatedExpense)} est.)`,
    updatedValue: `${regeneratedPlan.orchestrationStatus} (${mergedSchedule.length} slots)`,
  });

  return reconcileEventPlan({
    ...regeneratedPlan,
    id: currentPlan.id,
    createdAt: currentPlan.createdAt,
    updatedAt: new Date().toISOString(),
    mastermind: mergedMastermind,
    schedule: mergedSchedule,
    budget: mergedBudget as EventPlanRecord["budget"],
    checklist: mergedChecklist,
    changeHistory: [changeEntry, ...(currentPlan.changeHistory ?? [])].slice(
      0,
      60
    ),
  });
}
