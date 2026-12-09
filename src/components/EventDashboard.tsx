"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  Download,
  ListChecks,
  Loader2,
  Lock,
  MapPin,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  deriveCollaborationTimeline,
  deriveCorrectionHistory,
  deriveHeaderStatusBadge,
} from "@/lib/agent-insights";
import {
  analyzeEventAssumptions,
  createChangeLogEntry,
  detectScheduleConflicts,
  formatINR,
  getTaskTemporalStatus,
  getTodayIsoDate,
  normalizeAndCalculateBudget,
  normalizeExpenseItem,
  rebalanceBudgetToTarget,
  sortScheduleChronologically,
  validateTaskDependenciesAndDeadlines,
} from "@/lib/calculations";
import {
  BudgetExpenseItem,
  CHECKLIST_GROUPS,
  ChecklistGroup,
  ChecklistItem,
  DevilsAdvocateOutput,
  EventPlanRecord,
  PRIORITY_LEVELS,
  PriorityLevel,
  RISK_STATUSES,
  RiskStatus,
  ScheduleItem,
} from "@/types/event-plan";
import { AgentWorkspace } from "./AgentWorkspace";
import { BudgetDonutChart } from "./BudgetDonutChart";
import { BudgetOverviewSection } from "./BudgetOverviewSection";
import { ChangeHistoryPanel } from "./ChangeHistoryPanel";
import { CollaborationTimeline } from "./CollaborationTimeline";
import { ConfirmModal } from "./ConfirmModal";
import {
  AgentBadge,
  DashboardHeaderStatusBadge,
  ModeAndStorageBadges,
  OrchestrationStatusBadge,
  PriorityBadge,
  SeverityBadge,
} from "./StatusBadges";

interface EventDashboardProps {
  plan: EventPlanRecord;
  canUndo: boolean;
  isRegenerating: boolean;
  promptStudioUnlocked: boolean;
  promptLockReason: string;
  onOpenPromptStudio: () => void;
  onUndo: () => void;
  onRegenerate: () => void;
  onUpdatePlan: (updated: EventPlanRecord) => void;
}

type DashboardTab =
  | "overview"
  | "schedule"
  | "budget"
  | "checklist"
  | "risks"
  | "activity";

function formatDisplayTimestamp(iso?: string): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

export function EventDashboard({
  plan,
  canUndo,
  isRegenerating,
  promptStudioUnlocked,
  promptLockReason,
  onOpenPromptStudio,
  onUndo,
  onRegenerate,
  onUpdatePlan,
}: EventDashboardProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>("overview");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [completionFilter, setCompletionFilter] = useState<string>("all");
  const [expandedLogIds, setExpandedLogIds] = useState<Record<string, boolean>>(
    {}
  );

  // Schedule inline add / edit states
  const [newStart, setNewStart] = useState("17:30");
  const [newEnd, setNewEnd] = useState("18:15");
  const [newDayOffset, setNewDayOffset] = useState(0);
  const [newCrossesMidnight, setNewCrossesMidnight] = useState(false);
  const [newActivity, setNewActivity] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newTeam, setNewTeam] = useState("Core Organizing Team");
  const [newResources, setNewResources] = useState("");
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(
    null
  );
  const [editDraft, setEditDraft] = useState<ScheduleItem | null>(null);
  const [pendingDeleteSchedule, setPendingDeleteSchedule] = useState<{
    id: string;
    activity: string;
  } | null>(null);

  // Add Checklist Task local state
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDesc, setNewTaskDesc] = useState("");
  const [newTaskGroup, setNewTaskGroup] =
    useState<ChecklistGroup>("Before the event");
  const [newTaskPriority, setNewTaskPriority] =
    useState<PriorityLevel>("High");

  const completedTasksCount = useMemo(
    () => plan.checklist.filter((c) => c.completed).length,
    [plan.checklist]
  );
  const checklistProgressPct =
    plan.checklist.length > 0
      ? Math.round((completedTasksCount / plan.checklist.length) * 100)
      : 0;

  const headerBadge = useMemo(() => deriveHeaderStatusBadge(plan), [plan]);
  const todayIso = getTodayIsoDate();
  const timezoneLabel = plan.timezone || "Asia/Kolkata";

  const taskDependencyIssues = useMemo(
    () =>
      validateTaskDependenciesAndDeadlines(
        plan.mastermind.tasks,
        plan.input.eventDate,
        todayIso
      ),
    [plan.mastermind.tasks, plan.input.eventDate, todayIso]
  );

  const assumptionAnalysis = useMemo(
    () => analyzeEventAssumptions(plan.input),
    [plan.input]
  );

  const checklistStats = useMemo(() => {
    let overdue = 0;
    let upcoming = 0;
    for (const item of plan.checklist) {
      const status = getTaskTemporalStatus(
        item.deadline,
        item.completed,
        todayIso
      );
      if (status === "overdue") overdue += 1;
      else if (status === "upcoming") upcoming += 1;
    }
    return { overdue, upcoming };
  }, [plan.checklist, todayIso]);

  const timelineStages = useMemo(
    () =>
      deriveCollaborationTimeline({
        input: plan.input,
        createdAt: plan.createdAt,
        logs: plan.agentActivity,
        orchestrationStatus: plan.orchestrationStatus,
        reviewCyclesCompleted: plan.reviewCyclesCompleted,
        maxReviewCycles: plan.maxReviewCycles,
        unresolvedIssuesCount: plan.risks.filter(
          (r) => r.status === "Open" || r.status === "Unresolved"
        ).length,
      }),
    [plan]
  );

  const correctionCycles = useMemo(
    () => deriveCorrectionHistory(plan.agentActivity),
    [plan.agentActivity]
  );

  const pushHistory = (
    entry: Parameters<typeof createChangeLogEntry>[0]
  ) => [createChangeLogEntry(entry), ...(plan.changeHistory ?? [])].slice(0, 60);

  const handleToggleMastermindTask = (taskId: string) => {
    const target = plan.mastermind.tasks.find((t) => t.id === taskId);
    const nextTasks = plan.mastermind.tasks.map((t) =>
      t.id === taskId ? { ...t, completed: !t.completed } : t
    );
    onUpdatePlan({
      ...plan,
      updatedAt: new Date().toISOString(),
      mastermind: {
        ...plan.mastermind,
        tasks: nextTasks,
      },
      changeHistory: pushHistory({
        actor: "User",
        section: "Tasks",
        action: `${target?.completed ? "Reopened" : "Completed"} Mastermind task "${target?.title ?? taskId}"`,
        previousValue: target?.completed ? "Completed" : "Incomplete",
        updatedValue: target?.completed ? "Incomplete" : "Completed",
      }),
    });
  };

  // Budget Line-Item & Category Allocation Handlers
  const handleEditAllocationCap = (categoryId: string, rawValue: string) => {
    const num = Math.max(0, Math.round(Number(rawValue) || 0));
    const targetCat = plan.budget.find((c) => c.id === categoryId);
    const updatedInputs = plan.budget.map((cat) =>
      cat.id === categoryId
        ? {
            ...cat,
            allocatedAmount: num,
            isUserEdited: true,
          }
        : cat
    );
    const recalculated = normalizeAndCalculateBudget(
      updatedInputs,
      plan.input.totalBudgetInr,
      plan.input.guestCount
    );
    onUpdatePlan({
      ...plan,
      updatedAt: new Date().toISOString(),
      budget: recalculated.categories,
      budgetSummary: recalculated.summary,
      changeHistory: pushHistory({
        actor: "User",
        section: "Budget",
        action: `Updated allocation cap for ${targetCat?.category ?? "category"}`,
        previousValue: formatINR(targetCat?.allocatedAmount ?? 0),
        updatedValue: formatINR(num),
      }),
    });
  };

  const handleAddExpenseItem = (
    categoryId: string,
    draft: {
      name: string;
      quantity: number;
      unitCostInr: number;
      quotationInr: number;
      approvedInr: number;
      actualPaidInr: number;
    }
  ) => {
    const targetCat = plan.budget.find((c) => c.id === categoryId);
    const newItem = normalizeExpenseItem({
      id: `${categoryId}-item-${Date.now()}`,
      categoryId,
      name: draft.name,
      quantity: draft.quantity,
      unitCostInr: draft.unitCostInr,
      quotationInr: draft.quotationInr,
      approvedInr: draft.approvedInr,
      actualPaidInr: draft.actualPaidInr,
      source: "User",
      isUserCreated: true,
    });

    const updatedInputs = plan.budget.map((cat) =>
      cat.id === categoryId
        ? {
            ...cat,
            expenseItems: [...cat.expenseItems, newItem],
          }
        : cat
    );
    const recalculated = normalizeAndCalculateBudget(
      updatedInputs,
      plan.input.totalBudgetInr,
      plan.input.guestCount
    );

    onUpdatePlan({
      ...plan,
      updatedAt: new Date().toISOString(),
      budget: recalculated.categories,
      budgetSummary: recalculated.summary,
      changeHistory: pushHistory({
        actor: "User",
        section: "Budget",
        action: `Added budget item "${newItem.name}" to ${targetCat?.category ?? "category"}`,
        updatedValue: `${newItem.quantity} × ${formatINR(newItem.unitCostInr)} = ${formatINR(newItem.estimateInr)}`,
      }),
    });
  };

  const handleEditExpenseItem = (
    categoryId: string,
    itemId: string,
    patch: Partial<BudgetExpenseItem>
  ) => {
    const targetCat = plan.budget.find((c) => c.id === categoryId);
    const targetItem = targetCat?.expenseItems.find((ei) => ei.id === itemId);

    const updatedInputs = plan.budget.map((cat) => {
      if (cat.id !== categoryId) return cat;
      return {
        ...cat,
        expenseItems: cat.expenseItems.map((ei) =>
          ei.id === itemId
            ? normalizeExpenseItem({
                ...ei,
                ...patch,
                isUserEdited: true,
                source: "User",
              })
            : ei
        ),
      };
    });

    const recalculated = normalizeAndCalculateBudget(
      updatedInputs,
      plan.input.totalBudgetInr,
      plan.input.guestCount
    );
    const updatedItem = recalculated.categories
      .find((c) => c.id === categoryId)
      ?.expenseItems.find((ei) => ei.id === itemId);

    onUpdatePlan({
      ...plan,
      updatedAt: new Date().toISOString(),
      budget: recalculated.categories,
      budgetSummary: recalculated.summary,
      changeHistory: pushHistory({
        actor: "User",
        section: "Budget",
        action: `Edited "${targetItem?.name ?? "expense item"}" in ${targetCat?.category ?? "category"}`,
        previousValue: targetItem
          ? `Est ${formatINR(targetItem.estimateInr)} / Paid ${formatINR(targetItem.actualPaidInr)}`
          : undefined,
        updatedValue: updatedItem
          ? `Est ${formatINR(updatedItem.estimateInr)} / Paid ${formatINR(updatedItem.actualPaidInr)}`
          : undefined,
      }),
    });
  };

  const handleDeleteExpenseItem = (categoryId: string, itemId: string) => {
    const targetCat = plan.budget.find((c) => c.id === categoryId);
    const targetItem = targetCat?.expenseItems.find((ei) => ei.id === itemId);

    const updatedInputs = plan.budget.map((cat) =>
      cat.id === categoryId
        ? {
            ...cat,
            expenseItems: cat.expenseItems.filter((ei) => ei.id !== itemId),
          }
        : cat
    );

    const recalculated = normalizeAndCalculateBudget(
      updatedInputs,
      plan.input.totalBudgetInr,
      plan.input.guestCount
    );

    onUpdatePlan({
      ...plan,
      updatedAt: new Date().toISOString(),
      budget: recalculated.categories,
      budgetSummary: recalculated.summary,
      changeHistory: pushHistory({
        actor: "User",
        section: "Budget",
        action: `Deleted budget item "${targetItem?.name ?? itemId}" from ${targetCat?.category ?? "category"}`,
        previousValue: targetItem
          ? formatINR(targetItem.estimateInr)
          : undefined,
        updatedValue: "Removed",
      }),
    });
  };

  const handleAutoFitBudget = () => {
    const prevAlloc = plan.budgetSummary.totalAllocated;
    const fitted = rebalanceBudgetToTarget(
      plan.budget,
      plan.input.totalBudgetInr,
      plan.input.guestCount
    );
    onUpdatePlan({
      ...plan,
      updatedAt: new Date().toISOString(),
      budget: fitted.categories,
      budgetSummary: fitted.summary,
      changeHistory: pushHistory({
        actor: "User",
        section: "Budget",
        action: "Auto-fitted category allocations to total budget ceiling",
        previousValue: formatINR(prevAlloc),
        updatedValue: formatINR(fitted.summary.totalAllocated),
      }),
    });
  };

  // Schedule handlers (never silently shift user times; support midnight/multi-day)
  const handleAddScheduleItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newActivity.trim()) return;
    const item: ScheduleItem = {
      id: `sch-custom-${Date.now()}`,
      startTime: newStart,
      endTime: newEnd,
      dayOffset: newDayOffset,
      endDayOffset: newCrossesMidnight ? newDayOffset + 1 : newDayOffset,
      crossesMidnight: newCrossesMidnight,
      timezone: timezoneLabel,
      activity: newActivity.trim(),
      description: newDescription.trim() || "Custom organizer-added session.",
      responsibleTeam: newTeam.trim() || "Operations Team",
      requiredResources: newResources
        .split(",")
        .map((r) => r.trim())
        .filter(Boolean),
      source: "User",
      isUserCreated: true,
    };
    const nextSchedule = sortScheduleChronologically([...plan.schedule, item]);
    const nextConflicts = detectScheduleConflicts(nextSchedule);
    onUpdatePlan({
      ...plan,
      updatedAt: new Date().toISOString(),
      schedule: nextSchedule,
      scheduleConflicts: nextConflicts,
      changeHistory: pushHistory({
        actor: "User",
        section: "Schedule",
        action: `Added activity "${item.activity}"`,
        updatedValue: `Day +${newDayOffset} ${item.startTime}–${item.endTime}${newCrossesMidnight ? " (+1d)" : ""}`,
      }),
    });
    setNewActivity("");
    setNewDescription("");
    setNewResources("");
    setNewCrossesMidnight(false);
  };

  const handleSaveScheduleEdit = () => {
    if (!editDraft || !editDraft.activity.trim()) return;
    const prevItem = plan.schedule.find((s) => s.id === editDraft.id);
    const updatedItem: ScheduleItem = {
      ...editDraft,
      endDayOffset: editDraft.crossesMidnight
        ? (editDraft.dayOffset ?? 0) + 1
        : editDraft.dayOffset ?? 0,
      timezone: editDraft.timezone || timezoneLabel,
      source: "User",
      isUserEdited: true,
    };
    const replaced = plan.schedule.map((item) =>
      item.id === updatedItem.id ? updatedItem : item
    );
    const nextSchedule = sortScheduleChronologically(replaced);
    const nextConflicts = detectScheduleConflicts(nextSchedule);
    onUpdatePlan({
      ...plan,
      updatedAt: new Date().toISOString(),
      schedule: nextSchedule,
      scheduleConflicts: nextConflicts,
      changeHistory: pushHistory({
        actor: "User",
        section: "Schedule",
        action: `Edited schedule activity "${updatedItem.activity}"`,
        previousValue: prevItem
          ? `${prevItem.startTime}–${prevItem.endTime} (${prevItem.activity})`
          : undefined,
        updatedValue: `${updatedItem.startTime}–${updatedItem.endTime} (${updatedItem.activity})`,
      }),
    });
    setEditingScheduleId(null);
    setEditDraft(null);
  };

  const handleDeleteScheduleItem = (id: string) => {
    const target = plan.schedule.find((s) => s.id === id);
    const nextSchedule = plan.schedule.filter((s) => s.id !== id);
    const nextConflicts = detectScheduleConflicts(nextSchedule);
    onUpdatePlan({
      ...plan,
      updatedAt: new Date().toISOString(),
      schedule: nextSchedule,
      scheduleConflicts: nextConflicts,
      changeHistory: pushHistory({
        actor: "User",
        section: "Schedule",
        action: `Deleted schedule activity "${target?.activity ?? id}"`,
        previousValue: target
          ? `${target.startTime}–${target.endTime}`
          : undefined,
        updatedValue: "Removed",
      }),
    });
  };

  // Checklist handlers
  const handleToggleChecklist = (id: string) => {
    const target = plan.checklist.find((item) => item.id === id);
    const nextChecklist = plan.checklist.map((item) =>
      item.id === id ? { ...item, completed: !item.completed } : item
    );
    onUpdatePlan({
      ...plan,
      updatedAt: new Date().toISOString(),
      checklist: nextChecklist,
      changeHistory: pushHistory({
        actor: "User",
        section: "Checklist",
        action: `${target?.completed ? "Unchecked" : "Completed"} checklist task "${target?.title ?? id}"`,
        previousValue: target?.completed ? "Completed" : "Incomplete",
        updatedValue: target?.completed ? "Incomplete" : "Completed",
      }),
    });
  };

  const handleAddChecklistTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    const newItem: ChecklistItem = {
      id: `chk-custom-${Date.now()}`,
      group: newTaskGroup,
      title: newTaskTitle.trim(),
      description: newTaskDesc.trim() || "Added manually by organizer.",
      priority: newTaskPriority,
      deadline: plan.input.eventDate,
      completed: false,
      isUserCreated: true,
    };
    onUpdatePlan({
      ...plan,
      updatedAt: new Date().toISOString(),
      checklist: [...plan.checklist, newItem],
      changeHistory: pushHistory({
        actor: "User",
        section: "Checklist",
        action: `Added checklist task "${newItem.title}"`,
        updatedValue: `${newItem.group} (${newItem.priority})`,
      }),
    });
    setNewTaskTitle("");
    setNewTaskDesc("");
  };

  // Risk status update
  const handleRiskStatusChange = (riskId: string, status: RiskStatus) => {
    const target = plan.risks.find((r) => r.id === riskId);
    const nextRisks = plan.risks.map((r) =>
      r.id === riskId ? { ...r, status } : r
    );
    onUpdatePlan({
      ...plan,
      updatedAt: new Date().toISOString(),
      risks: nextRisks,
      changeHistory: pushHistory({
        actor: "User",
        section: "Risks",
        action: `Updated risk status for "${target?.title ?? riskId}"`,
        previousValue: target?.status,
        updatedValue: status,
      }),
    });
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(plan, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${plan.eventName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")}-plan.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabs: Array<{ id: DashboardTab; label: string; badge?: string }> = [
    { id: "overview", label: "Overview" },
    {
      id: "schedule",
      label: "Schedule",
      badge:
        plan.scheduleConflicts.length > 0
          ? `${plan.scheduleConflicts.length} conflict`
          : `${plan.schedule.length}`,
    },
    {
      id: "budget",
      label: "Budget",
      badge:
        plan.budgetSummary.isAllocatedOverBudget ||
        plan.budgetSummary.isExpenseOverBudget ||
        plan.budgetSummary.isActualOverBudget
          ? "Over!"
          : "INR",
    },
    {
      id: "checklist",
      label: "Checklist",
      badge: `${completedTasksCount}/${plan.checklist.length}`,
    },
    {
      id: "risks",
      label: "Risks",
      badge: `${plan.risks.length}`,
    },
    {
      id: "activity",
      label: "Agent Activity",
      badge: `${plan.agentActivity.length}`,
    },
  ];

  const openBlockingRisksCount = plan.risks.filter(
    (r) =>
      (r.severity === "Critical" || r.severity === "High") &&
      (r.status === "Open" || r.status === "Unresolved")
  ).length;

  return (
    <section className="space-y-6">
      {/* EVENT OVERVIEW HEADER */}
      <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-[var(--bg-subtle)] px-2.5 py-0.5 text-xs font-semibold text-[var(--text-secondary)]">
                {plan.input.eventType}
              </span>
              <DashboardHeaderStatusBadge status={headerBadge} />
              <span className="rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                {plan.reviewCyclesCompleted}/{plan.maxReviewCycles} review
                cycle(s)
              </span>
            </div>

            <h2 className="mt-2.5 font-serif text-3xl tracking-tight text-[var(--text-primary)] sm:text-4xl">
              {plan.eventName}
            </h2>

            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <strong>Date:</strong> {plan.input.eventDate} ({timezoneLabel})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <strong>Guests:</strong> {plan.input.guestCount}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <strong>Location:</strong>{" "}
                {plan.input.location?.trim() || "Unspecified (assumed)"}
              </span>
              <span>
                <strong>Venue:</strong>{" "}
                {plan.input.venueInfo?.trim() || "Unspecified (assumed)"}
              </span>
              {plan.input.durationHours && (
                <span>
                  <strong>Duration:</strong> {plan.input.durationHours}h
                </span>
              )}
              {plan.input.foodPreferences && (
                <span>
                  <strong>Catering:</strong> {plan.input.foodPreferences}
                </span>
              )}
              <span>
                <strong>Total Budget:</strong>{" "}
                <span className="font-mono font-semibold text-[var(--text-primary)]">
                  {formatINR(plan.budgetSummary.totalAvailableBudget)}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                <Clock className="h-3.5 w-3.5" />
                Last updated: {formatDisplayTimestamp(plan.updatedAt)}
              </span>
            </div>

            <div className="mt-3">
              <ModeAndStorageBadges
                mode={plan.mode}
                persistenceSource={plan.persistenceSource}
              />
              <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                {plan.modeReason}
              </p>
            </div>
          </div>

          <div className="no-print flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-input)] bg-[var(--bg-subtle)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Undo
            </button>
            <button
              type="button"
              onClick={onRegenerate}
              disabled={isRegenerating}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#C7D2FE] bg-[#EEF2FF] px-3 py-2 text-xs font-semibold text-[#2E47A3] transition hover:bg-[#E0E7FF] disabled:opacity-60 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200"
            >
              {isRegenerating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Regenerate with AI
            </button>
            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-input)] bg-[var(--bg-subtle)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Brief
            </button>
          </div>
        </div>

        {/* Warning Banner if Completed With Warnings */}
        {plan.orchestrationStatus === "Completed With Warnings" && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-[#FCD34D] bg-[#FFFBEB] p-3.5 text-xs text-[#92400E] dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">
                NEEDS ATTENTION — Completed With Warnings (Not Auto-Approved)
              </p>
              <p className="mt-0.5">
                Devil&apos;s Advocate reached the {plan.maxReviewCycles}-cycle
                limit with {openBlockingRisksCount} unresolved Critical/High
                issue(s). Inspect the Risks tab before committing funds.
              </p>
            </div>
          </div>
        )}

        {/* 4 Summary Metrics Below Header */}
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Available Budget
            </p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[var(--text-primary)]">
              {formatINR(plan.budgetSummary.totalAvailableBudget)}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              {formatINR(plan.budgetSummary.availablePerGuestCeiling)}/guest
              ceiling
            </p>
          </div>

          <div
            className={`rounded-lg border p-4 ${
              plan.budgetSummary.isExpenseOverBudget ||
              plan.budgetSummary.isAllocatedOverBudget
                ? "border-[#FCA5A5] bg-[#FEF2F2] dark:border-red-700 dark:bg-red-950/60"
                : "border-[var(--border-default)] bg-[var(--bg-subtle)]"
            }`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Projected Expenditure
            </p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[var(--text-primary)]">
              {formatINR(plan.budgetSummary.totalEstimatedExpense)}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              Category Allocations: {formatINR(plan.budgetSummary.totalAllocated)}{" "}
              ({plan.budgetSummary.allocatedPercentage}%)
            </p>
          </div>

          <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Remaining Funds
            </p>
            <p
              className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
                plan.budgetSummary.remainingBudget < 0
                  ? "text-[#B91C1C] dark:text-red-300"
                  : "text-[#166534] dark:text-emerald-300"
              }`}
            >
              {formatINR(plan.budgetSummary.remainingBudget)}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              {plan.budgetSummary.hasActualExpenses
                ? `Actual paid: ${formatINR(plan.budgetSummary.totalActualExpense)}`
                : "Total Budget minus Projected Spend"}
            </p>
          </div>

          <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Preparation Progress
              </p>
              <span className="font-mono text-xs font-bold text-[#166534] dark:text-emerald-300">
                {checklistProgressPct}%
              </span>
            </div>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[var(--text-primary)]">
              {completedTasksCount} / {plan.checklist.length}
            </p>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--border-default)]">
              <div
                className="h-full bg-[#166534] transition-all dark:bg-emerald-500"
                style={{ width: `${checklistProgressPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="no-print mt-5 flex flex-wrap gap-1.5 border-t border-[var(--border-subtle)] pt-4">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? "bg-[#14181F] text-white dark:bg-[#F1EFE9] dark:text-[#111317]"
                    : "bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                      active
                        ? "bg-white/20 text-white dark:bg-black/15 dark:text-[#111317]"
                        : "bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* PRINT-ONLY COMPLETE BRIEF (Ensures printing from ANY tab includes all latest edits) */}
      <div className="hidden print:block space-y-6 text-xs text-[#14181F]">
        <div className="rounded-lg border border-[#DDD6C9] p-4">
          <h3 className="text-base font-bold">
            Schedule ({timezoneLabel}) — {plan.schedule.length} Activities
          </h3>
          {plan.scheduleConflicts.length > 0 && (
            <p className="mt-1 font-semibold text-[#B91C1C]">
              Conflicts: {plan.scheduleConflicts.map((c) => c.message).join(" | ")}
            </p>
          )}
          <table className="mt-2 w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[#DDD6C9]">
                <th className="py-1 pr-2">Day / Time</th>
                <th className="py-1 px-2">Activity</th>
                <th className="py-1 px-2">Team</th>
                <th className="py-1 pl-2">Source</th>
              </tr>
            </thead>
            <tbody>
              {plan.schedule.map((s) => (
                <tr key={s.id} className="border-b border-[#EFEAE1]">
                  <td className="py-1 pr-2 font-mono">
                    {s.dayOffset ? `Day +${s.dayOffset} ` : ""}
                    {s.startTime}–{s.endTime}
                    {s.crossesMidnight ? " (+1d)" : ""}
                  </td>
                  <td className="py-1 px-2 font-semibold">{s.activity}</td>
                  <td className="py-1 px-2">{s.responsibleTeam}</td>
                  <td className="py-1 pl-2">{s.source || "Workhorse"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-lg border border-[#DDD6C9] p-4">
          <h3 className="text-base font-bold">
            Budget Summary &amp; Line Items (INR)
          </h3>
          <p className="mt-1 font-mono">
            Total Budget: {formatINR(plan.budgetSummary.totalAvailableBudget)} |
            Allocated: {formatINR(plan.budgetSummary.totalAllocated)} |
            Projected: {formatINR(plan.budgetSummary.totalEstimatedExpense)} |
            Actual Paid: {formatINR(plan.budgetSummary.totalActualExpense)} |
            Remaining Projected: {formatINR(plan.budgetSummary.remainingBudget)}
          </p>
          <table className="mt-2 w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[#DDD6C9]">
                <th className="py-1 pr-2">Category</th>
                <th className="py-1 px-2">Allocated</th>
                <th className="py-1 px-2">Projected</th>
                <th className="py-1 pl-2">Actual Paid</th>
              </tr>
            </thead>
            <tbody>
              {plan.budget.map((b) => (
                <tr key={b.id} className="border-b border-[#EFEAE1]">
                  <td className="py-1 pr-2 font-semibold">{b.category}</td>
                  <td className="py-1 px-2 font-mono">
                    {formatINR(b.allocatedAmount)}
                  </td>
                  <td className="py-1 px-2 font-mono">
                    {formatINR(b.estimatedExpense)}
                  </td>
                  <td className="py-1 pl-2 font-mono">
                    {formatINR(b.actualExpense)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-lg border border-[#DDD6C9] p-4">
          <h3 className="text-base font-bold">
            Preparation Checklist ({completedTasksCount}/{plan.checklist.length})
          </h3>
          <ul className="mt-2 space-y-1">
            {plan.checklist.map((c) => (
              <li key={c.id}>
                [{c.completed ? "x" : " "}] {c.title} ({c.priority}, Due{" "}
                {c.deadline})
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === "overview" && (
        <div className="space-y-6 print:hidden">
          <AgentWorkspace
            plan={plan}
            promptStudioUnlocked={promptStudioUnlocked}
            onOpenPromptStudio={onOpenPromptStudio}
            lockReason={promptLockReason}
          />

          <CollaborationTimeline
            stages={timelineStages}
            correctionCycles={correctionCycles}
          />

          {/* Budget Snapshot & Donut Preview */}
          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
              <div>
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  Budget Allocation Snapshot
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Total Budget {formatINR(plan.budgetSummary.totalAvailableBudget)}{" "}
                  • Category Allocations{" "}
                  {formatINR(plan.budgetSummary.totalAllocated)} • Projected
                  Spend {formatINR(plan.budgetSummary.totalEstimatedExpense)} •
                  Remaining Funds {formatINR(plan.budgetSummary.remainingBudget)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("budget")}
                className="no-print cursor-pointer rounded-lg border border-[var(--border-input)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                Open Full Budget Editor →
              </button>
            </div>
            <BudgetDonutChart
              categories={plan.budget}
              summary={plan.budgetSummary}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5">
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  Event Objectives &amp; Mastermind Stages
                </h3>
                <ul className="mt-3 space-y-2 text-sm text-[var(--text-secondary)]">
                  {plan.mastermind.eventObjectives.map((obj, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--agent-mm-accent)]" />
                      <span>{obj}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
                  {plan.mastermind.preparationStages.map((stage) => (
                    <div
                      key={stage.name}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3"
                    >
                      <p className="text-xs font-bold text-[var(--text-primary)]">
                        {stage.name}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-[var(--agent-mm-accent)]">
                        {stage.timeframe}
                      </p>
                      <p className="mt-1 text-xs text-[var(--text-muted)]">
                        {stage.objective}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-[var(--text-primary)]">
                    Mastermind Task Dependency Map
                  </h3>
                  {taskDependencyIssues.length === 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#86EFAC] bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#14532D] dark:border-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-200">
                      <CheckCircle2 className="h-3 w-3" />
                      Dependency Order Verified
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#FCD34D] bg-[#FFFBEB] px-2.5 py-0.5 text-[11px] font-semibold text-[#92400E] dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-200">
                      <AlertTriangle className="h-3 w-3" />
                      {taskDependencyIssues.length} Deadline/Dependency
                      Warning(s)
                    </span>
                  )}
                </div>

                {taskDependencyIssues.length > 0 && (
                  <div className="mt-3 space-y-1.5">
                    {taskDependencyIssues.map((issue) => (
                      <div
                        key={issue.id}
                        className="flex items-start gap-2 rounded-md border border-[#FCD34D] bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E] dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200"
                      >
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{issue.message}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-3 divide-y divide-[var(--border-subtle)]">
                  {plan.mastermind.tasks.map((task) => {
                    const temporal = getTaskTemporalStatus(
                      task.suggestedDeadline,
                      Boolean(task.completed),
                      todayIso
                    );
                    const hasTaskIssue = taskDependencyIssues.some(
                      (i) => i.taskId === task.id
                    );
                    return (
                      <label
                        key={task.id}
                        className={`flex cursor-pointer flex-col gap-1.5 py-2.5 transition sm:flex-row sm:items-center sm:justify-between ${
                          hasTaskIssue
                            ? "rounded bg-[#FFFBEB]/60 px-2 dark:bg-amber-950/30"
                            : "hover:bg-[var(--bg-subtle)]/50"
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={Boolean(task.completed)}
                            onChange={() => handleToggleMastermindTask(task.id)}
                            className="mt-1 h-4 w-4 rounded border-[var(--border-input)] accent-[#6D28D9]"
                          />
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                                {task.id}
                              </span>
                              <span
                                className={`text-sm font-semibold ${
                                  task.completed
                                    ? "text-[var(--text-muted)] line-through"
                                    : "text-[var(--text-primary)]"
                                }`}
                              >
                                {task.title}
                              </span>
                              <PriorityBadge priority={task.priority} />
                            </div>
                            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                              {task.stage} • Owner: {task.ownerRole}
                              {task.dependencies.length > 0
                                ? ` • Depends on: ${task.dependencies.join(", ")}`
                                : " • Root milestone"}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2 pl-6 sm:pl-0">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              temporal === "completed"
                                ? "bg-[#DCFCE7] text-[#14532D] dark:bg-emerald-950 dark:text-emerald-200"
                                : temporal === "overdue"
                                ? "bg-[#FEE2E2] text-[#991B1B] dark:bg-red-950 dark:text-red-200"
                                : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                            }`}
                          >
                            {temporal === "completed"
                              ? "Completed"
                              : temporal === "overdue"
                              ? "Overdue"
                              : "Upcoming"}
                          </span>
                          <span className="font-mono text-xs text-[var(--text-secondary)]">
                            Due {task.suggestedDeadline}
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-6 lg:col-span-5">
              <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5">
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  Required Resources &amp; Logistics
                </h3>
                <ul className="mt-3 space-y-2 text-xs text-[var(--text-secondary)]">
                  {plan.resources.map((res, idx) => (
                    <li
                      key={idx}
                      className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2"
                    >
                      {res}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5">
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  Planning Assumptions &amp; Confirmed Constraints
                </h3>

                <div className="mt-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 text-xs">
                  <p className="font-semibold text-[var(--text-primary)]">
                    User-Provided Constraints vs. Unconfirmed Baselines
                  </p>
                  <ul className="mt-1.5 space-y-1 text-[var(--text-secondary)]">
                    <li>
                      <strong>Confirmed Input:</strong> {plan.input.eventType}{" "}
                      • {plan.input.eventDate} • {plan.input.guestCount} guests
                      • {formatINR(plan.input.totalBudgetInr)}
                    </li>
                    <li>
                      <strong>Venue / Location:</strong>{" "}
                      {plan.input.venueInfo?.trim()
                        ? `${plan.input.venueInfo} (booking unconfirmed)`
                        : "Not provided — venue assumed"}
                      {plan.input.location?.trim()
                        ? ` in ${plan.input.location}`
                        : " (city unspecified)"}
                    </li>
                  </ul>
                </div>

                {assumptionAnalysis.warnings.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {assumptionAnalysis.warnings.map((w) => (
                      <div
                        key={w.id}
                        className={`rounded-md border px-3 py-2 text-xs ${
                          w.severity === "High"
                            ? "border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B] dark:border-red-700 dark:bg-red-950/50 dark:text-red-200"
                            : "border-[#FCD34D] bg-[#FFFBEB] text-[#92400E] dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200"
                        }`}
                      >
                        <p className="font-semibold">{w.title}</p>
                        <p className="mt-0.5 leading-relaxed">{w.message}</p>
                      </div>
                    ))}
                  </div>
                )}

                <ul className="mt-3 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {plan.mastermind.planningAssumptions.map((a, idx) => (
                    <li key={idx}>{a}</li>
                  ))}
                  {plan.executionNotes.map((n, idx) => (
                    <li key={`note-${idx}`}>{n}</li>
                  ))}
                </ul>
                <p className="mt-3 rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] p-2.5 text-[11px] text-[var(--text-muted)]">
                  {assumptionAnalysis.bookingDisclaimer}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SCHEDULE */}
      {activeTab === "schedule" && (
        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 shadow-xs sm:p-6 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
            <div>
              <h3 className="text-lg font-bold text-[var(--text-primary)]">
                Chronological Event Schedule
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Timezone: <span className="font-mono">{timezoneLabel}</span> •
                Supports multi-day and midnight-crossing slots without shifting
                user-created activities.
              </p>
            </div>
            {plan.scheduleConflicts.length === 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#86EFAC] bg-[#DCFCE7] px-3 py-1 text-xs font-semibold text-[#14532D] dark:border-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Zero Timing Conflicts
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FCA5A5] bg-[#FEE2E2] px-3 py-1 text-xs font-semibold text-[#991B1B] dark:border-red-700 dark:bg-red-950/70 dark:text-red-200">
                <AlertTriangle className="h-3.5 w-3.5" />
                {plan.scheduleConflicts.length} Scheduling Warning(s)
              </span>
            )}
          </div>

          {plan.scheduleConflicts.length > 0 && (
            <div className="mt-4 space-y-2">
              {plan.scheduleConflicts.map((c) => (
                <div
                  key={c.id}
                  className="flex items-start gap-2 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B] dark:border-red-700 dark:bg-red-950/50 dark:text-red-200"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{c.message}</span>
                </div>
              ))}
            </div>
          )}

          {plan.schedule.length === 0 ? (
            <div className="mt-5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
              No schedule sessions yet. Use the form below to add your first
              time block.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-default)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="py-2.5 pr-3">Day</th>
                    <th className="py-2.5 px-3">Start</th>
                    <th className="py-2.5 px-3">End</th>
                    <th className="py-2.5 px-3">Activity</th>
                    <th className="py-2.5 px-3">Description</th>
                    <th className="py-2.5 px-3">Responsible Team</th>
                    <th className="py-2.5 px-3">Required Resources</th>
                    <th className="no-print py-2.5 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {plan.schedule.map((item) => {
                    const hasConflict = plan.scheduleConflicts.some((c) =>
                      c.itemIds.includes(item.id)
                    );
                    const isEditing =
                      editingScheduleId === item.id && editDraft !== null;

                    if (isEditing && editDraft) {
                      return (
                        <tr
                          key={item.id}
                          className="bg-[#EEF2FF]/50 dark:bg-indigo-950/30"
                        >
                          <td className="py-2.5 pr-2">
                            <select
                              value={editDraft.dayOffset ?? 0}
                              onChange={(e) =>
                                setEditDraft({
                                  ...editDraft,
                                  dayOffset: Number(e.target.value),
                                })
                              }
                              aria-label="Edit day offset"
                              className="rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
                            >
                              <option value={0}>Day +0</option>
                              <option value={1}>Day +1</option>
                              <option value={2}>Day +2</option>
                            </select>
                          </td>
                          <td className="py-2.5 px-2">
                            <input
                              type="time"
                              value={editDraft.startTime}
                              onChange={(e) =>
                                setEditDraft({
                                  ...editDraft,
                                  startTime: e.target.value,
                                })
                              }
                              aria-label="Edit start time"
                              className="rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-xs text-[var(--text-primary)]"
                            />
                          </td>
                          <td className="py-2.5 px-2">
                            <div className="space-y-1">
                              <input
                                type="time"
                                value={editDraft.endTime}
                                onChange={(e) =>
                                  setEditDraft({
                                    ...editDraft,
                                    endTime: e.target.value,
                                  })
                                }
                                aria-label="Edit end time"
                                className="rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-xs text-[var(--text-primary)]"
                              />
                              <label className="flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
                                <input
                                  type="checkbox"
                                  checked={Boolean(editDraft.crossesMidnight)}
                                  onChange={(e) =>
                                    setEditDraft({
                                      ...editDraft,
                                      crossesMidnight: e.target.checked,
                                    })
                                  }
                                />
                                +1d midnight
                              </label>
                            </div>
                          </td>
                          <td className="py-2.5 px-2">
                            <input
                              type="text"
                              value={editDraft.activity}
                              onChange={(e) =>
                                setEditDraft({
                                  ...editDraft,
                                  activity: e.target.value,
                                })
                              }
                              aria-label="Edit activity name"
                              className="w-full rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
                            />
                          </td>
                          <td className="py-2.5 px-2">
                            <input
                              type="text"
                              value={editDraft.description}
                              onChange={(e) =>
                                setEditDraft({
                                  ...editDraft,
                                  description: e.target.value,
                                })
                              }
                              aria-label="Edit description"
                              className="w-full rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
                            />
                          </td>
                          <td className="py-2.5 px-2">
                            <input
                              type="text"
                              value={editDraft.responsibleTeam}
                              onChange={(e) =>
                                setEditDraft({
                                  ...editDraft,
                                  responsibleTeam: e.target.value,
                                })
                              }
                              aria-label="Edit team"
                              className="w-full rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
                            />
                          </td>
                          <td className="py-2.5 px-2">
                            <input
                              type="text"
                              value={editDraft.requiredResources.join(", ")}
                              onChange={(e) =>
                                setEditDraft({
                                  ...editDraft,
                                  requiredResources: e.target.value
                                    .split(",")
                                    .map((r) => r.trim())
                                    .filter(Boolean),
                                })
                              }
                              aria-label="Edit resources"
                              className="w-full rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
                            />
                          </td>
                          <td className="no-print py-2.5 pl-2 text-right">
                            <div className="inline-flex gap-1">
                              <button
                                type="button"
                                onClick={handleSaveScheduleEdit}
                                className="cursor-pointer rounded bg-[#166534] p-1.5 text-white hover:bg-[#14532D]"
                                title="Save"
                                aria-label="Save schedule edit"
                              >
                                <Save className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingScheduleId(null);
                                  setEditDraft(null);
                                }}
                                className="cursor-pointer rounded border border-[var(--border-input)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-muted)]"
                                title="Cancel"
                                aria-label="Cancel schedule edit"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr
                        key={item.id}
                        className={
                          hasConflict
                            ? "bg-[#FEF2F2]/80 dark:bg-red-950/30"
                            : "transition-colors hover:bg-[var(--bg-subtle)]"
                        }
                      >
                        <td className="py-3 pr-3 font-mono text-[11px] text-[var(--text-muted)]">
                          Day +{item.dayOffset ?? 0}
                        </td>
                        <td className="py-3 px-3 font-mono font-semibold text-[var(--text-primary)]">
                          {item.startTime}
                        </td>
                        <td className="py-3 px-3 font-mono font-semibold text-[var(--text-primary)]">
                          {item.endTime}
                          {item.crossesMidnight && (
                            <span className="ml-1 rounded bg-[var(--bg-subtle)] px-1 py-0.5 text-[10px] text-[var(--text-muted)]">
                              +1d
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {item.activity}
                          </span>
                          {(item.isUserCreated || item.isUserEdited) && (
                            <span className="ml-1.5 rounded border border-[#C7D2FE] bg-[#EEF2FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#2E47A3] dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200">
                              User
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-[var(--text-secondary)]">
                          {item.description}
                        </td>
                        <td className="py-3 px-3">
                          <span className="inline-block rounded border border-[var(--border-default)] bg-[var(--bg-subtle)] px-2 py-0.5 font-medium text-[var(--agent-wh-accent)]">
                            {item.responsibleTeam}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-wrap gap-1">
                            {item.requiredResources.map((res, idx) => (
                              <span
                                key={idx}
                                className="rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[11px] text-[var(--text-muted)]"
                              >
                                {res}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="no-print py-3 pl-3 text-right">
                          <div className="inline-flex gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingScheduleId(item.id);
                                setEditDraft({ ...item });
                              }}
                              title="Edit slot"
                              aria-label={`Edit ${item.activity}`}
                              className="cursor-pointer rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingDeleteSchedule({
                                  id: item.id,
                                  activity: item.activity,
                                })
                              }
                              title="Remove slot"
                              aria-label={`Remove ${item.activity}`}
                              className="cursor-pointer rounded p-1.5 text-[var(--text-muted)] hover:bg-[#FEF2F2] hover:text-[#B91C1C] dark:hover:bg-red-950/50 dark:hover:text-red-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Add Schedule Item */}
          <form
            onSubmit={handleAddScheduleItem}
            className="no-print mt-6 grid gap-3 rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-4 sm:grid-cols-6"
          >
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-muted)]">
                Day
              </label>
              <select
                value={newDayOffset}
                onChange={(e) => setNewDayOffset(Number(e.target.value))}
                aria-label="New activity day"
                className="mt-1 w-full rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <option value={0}>Day +0 (Event Day)</option>
                <option value={1}>Day +1 (Next Day)</option>
                <option value={2}>Day +2</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-muted)]">
                Start (24h)
              </label>
              <input
                type="time"
                value={newStart}
                onChange={(e) => setNewStart(e.target.value)}
                aria-label="New activity start time"
                className="mt-1 w-full rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2 py-1.5 font-mono text-xs text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-muted)]">
                End (24h)
              </label>
              <input
                type="time"
                value={newEnd}
                onChange={(e) => setNewEnd(e.target.value)}
                aria-label="New activity end time"
                className="mt-1 w-full rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2 py-1.5 font-mono text-xs text-[var(--text-primary)]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-[var(--text-muted)]">
                Activity Title
              </label>
              <input
                type="text"
                placeholder="e.g., Late-Night Afterparty / Sponsor Showcase"
                value={newActivity}
                onChange={(e) => setNewActivity(e.target.value)}
                aria-label="New activity title"
                className="mt-1 w-full rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="inline-flex w-full cursor-pointer items-center justify-center gap-1 rounded-lg bg-[#14181F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#262D3B] dark:bg-[#F1EFE9] dark:text-[#111317] dark:hover:bg-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Slot
              </button>
            </div>
            <div className="sm:col-span-2">
              <input
                type="text"
                placeholder="Responsible team"
                value={newTeam}
                onChange={(e) => setNewTeam(e.target.value)}
                aria-label="New activity team"
                className="w-full rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              />
            </div>
            <div className="sm:col-span-2">
              <input
                type="text"
                placeholder="Description / resources (optional)"
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                aria-label="New activity description"
                className="w-full rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)] sm:col-span-2">
              <input
                type="checkbox"
                checked={newCrossesMidnight}
                onChange={(e) => setNewCrossesMidnight(e.target.checked)}
                className="h-4 w-4 rounded border-[var(--border-input)]"
              />
              <span>Crosses midnight (+1 day)</span>
            </label>
          </form>

          <ConfirmModal
            open={pendingDeleteSchedule !== null}
            title="Delete Schedule Activity?"
            description={
              pendingDeleteSchedule
                ? `Remove "${pendingDeleteSchedule.activity}" from your event schedule? Conflicts will be recalculated immediately.`
                : ""
            }
            confirmLabel="Delete Activity"
            onCancel={() => setPendingDeleteSchedule(null)}
            onConfirm={() => {
              if (pendingDeleteSchedule) {
                handleDeleteScheduleItem(pendingDeleteSchedule.id);
                setPendingDeleteSchedule(null);
              }
            }}
          />
        </div>
      )}

      {/* TAB 3: BUDGET */}
      {activeTab === "budget" && (
        <div className="print:hidden">
          <BudgetOverviewSection
            categories={plan.budget}
            summary={plan.budgetSummary}
            guestCount={plan.input.guestCount}
            onEditAllocationCap={handleEditAllocationCap}
            onAddExpenseItem={handleAddExpenseItem}
            onEditExpenseItem={handleEditExpenseItem}
            onDeleteExpenseItem={handleDeleteExpenseItem}
            onAutoFit={handleAutoFitBudget}
          />
        </div>
      )}

      {/* TAB 4: CHECKLIST */}
      {activeTab === "checklist" && (
        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 shadow-xs sm:p-6 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
            <div className="flex items-center gap-2.5">
              <ListChecks className="h-5 w-5 text-[#166534] dark:text-emerald-300" />
              <div>
                <h3 className="text-lg font-bold text-[var(--text-primary)]">
                  Preparation Checklist ({completedTasksCount}/
                  {plan.checklist.length} Complete • {checklistProgressPct}%)
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  {completedTasksCount} Completed • {checklistStats.upcoming}{" "}
                  Upcoming • {checklistStats.overdue} Overdue.{" "}
                  {plan.persistenceSource === "supabase"
                    ? "Saved to Supabase PostgreSQL."
                    : "Saved in Local Browser Storage (Demo Persistence)."}
                </p>
              </div>
            </div>

            <div className="no-print flex flex-wrap gap-2">
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                aria-label="Filter tasks by priority"
                className="rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]"
              >
                <option value="all">All Priorities</option>
                {PRIORITY_LEVELS.map((p) => (
                  <option key={p} value={p}>
                    {p} Priority
                  </option>
                ))}
              </select>

              <select
                value={completionFilter}
                onChange={(e) => setCompletionFilter(e.target.value)}
                aria-label="Filter tasks by completion status"
                className="rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]"
              >
                <option value="all">All Statuses</option>
                <option value="overdue">Overdue Only</option>
                <option value="pending">Upcoming (Incomplete)</option>
                <option value="completed">Completed Only</option>
              </select>
            </div>
          </div>

          {checklistStats.overdue > 0 && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B] dark:border-red-700 dark:bg-red-950/50 dark:text-red-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <strong>{checklistStats.overdue} Overdue Task(s):</strong>{" "}
                Incomplete task deadline(s) precede today ({todayIso}).
                Prioritize or adjust schedule compression immediately.
              </span>
            </div>
          )}

          {(() => {
            const visibleCount = plan.checklist.filter((item) => {
              if (
                priorityFilter !== "all" &&
                item.priority !== priorityFilter
              ) {
                return false;
              }
              const temporal = getTaskTemporalStatus(
                item.deadline,
                item.completed,
                todayIso
              );
              if (completionFilter === "overdue" && temporal !== "overdue")
                return false;
              if (completionFilter === "pending" && item.completed) return false;
              if (completionFilter === "completed" && !item.completed)
                return false;
              return true;
            }).length;

            if (visibleCount === 0) {
              return (
                <div className="mt-5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
                  No checklist tasks match the selected filters.
                </div>
              );
            }
            return null;
          })()}

          <div className="mt-5 space-y-6">
            {CHECKLIST_GROUPS.map((group) => {
              const items = plan.checklist.filter((item) => {
                if (item.group !== group) return false;
                if (
                  priorityFilter !== "all" &&
                  item.priority !== priorityFilter
                ) {
                  return false;
                }
                const temporal = getTaskTemporalStatus(
                  item.deadline,
                  item.completed,
                  todayIso
                );
                if (completionFilter === "overdue" && temporal !== "overdue")
                  return false;
                if (completionFilter === "pending" && item.completed)
                  return false;
                if (completionFilter === "completed" && !item.completed)
                  return false;
                return true;
              });
              if (items.length === 0) return null;

              return (
                <div key={group}>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    {group} ({items.filter((i) => i.completed).length}/
                    {items.length})
                  </h4>
                  <div className="mt-2 space-y-2">
                    {items.map((item) => {
                      const temporal = getTaskTemporalStatus(
                        item.deadline,
                        item.completed,
                        todayIso
                      );
                      return (
                        <label
                          key={item.id}
                          className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition ${
                            item.completed
                              ? "border-[#BBF7D0] bg-[#F6FCF8] dark:border-emerald-800 dark:bg-emerald-950/30"
                              : temporal === "overdue"
                              ? "border-[#FCA5A5] bg-[#FEF2F2]/70 dark:border-red-700 dark:bg-red-950/40"
                              : "border-[var(--border-default)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)]"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={item.completed}
                            onChange={() => handleToggleChecklist(item.id)}
                            className="mt-0.5 h-4 w-4 rounded border-[var(--border-input)] accent-[#166534]"
                          />
                          <div className="flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span
                                className={`text-sm font-semibold ${
                                  item.completed
                                    ? "text-[var(--text-muted)] line-through"
                                    : "text-[var(--text-primary)]"
                                }`}
                              >
                                {item.title}
                              </span>
                              <div className="flex items-center gap-2">
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                    temporal === "completed"
                                      ? "bg-[#DCFCE7] text-[#14532D] dark:bg-emerald-950 dark:text-emerald-200"
                                      : temporal === "overdue"
                                      ? "bg-[#FEE2E2] text-[#991B1B] dark:bg-red-950 dark:text-red-200"
                                      : "bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                                  }`}
                                >
                                  {temporal === "completed"
                                    ? "Completed"
                                    : temporal === "overdue"
                                    ? "Overdue"
                                    : "Upcoming"}
                                </span>
                                <PriorityBadge priority={item.priority} />
                                <span className="font-mono text-[11px] text-[var(--text-muted)]">
                                  {item.deadline}
                                </span>
                              </div>
                            </div>
                            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                              {item.description}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={handleAddChecklistTask}
            className="no-print mt-6 grid gap-3 rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-4 sm:grid-cols-6"
          >
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-[var(--text-muted)]">
                New Task Title
              </label>
              <input
                type="text"
                placeholder="e.g., Confirm photographer arrival slot"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                className="mt-1 w-full rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-[var(--text-muted)]">
                Phase Group
              </label>
              <select
                value={newTaskGroup}
                onChange={(e) =>
                  setNewTaskGroup(e.target.value as ChecklistGroup)
                }
                className="mt-1 w-full rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              >
                {CHECKLIST_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-muted)]">
                Priority
              </label>
              <select
                value={newTaskPriority}
                onChange={(e) =>
                  setNewTaskPriority(e.target.value as PriorityLevel)
                }
                className="mt-1 w-full rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              >
                {PRIORITY_LEVELS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="inline-flex w-full cursor-pointer items-center justify-center gap-1 rounded-lg bg-[#14181F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#262D3B] dark:bg-[#F1EFE9] dark:text-[#111317] dark:hover:bg-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Task
              </button>
            </div>
            <div className="sm:col-span-6">
              <input
                type="text"
                placeholder="Task description (optional)"
                value={newTaskDesc}
                onChange={(e) => setNewTaskDesc(e.target.value)}
                className="w-full rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              />
            </div>
          </form>
        </div>
      )}

      {/* TAB 5: RISKS */}
      {activeTab === "risks" && (
        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 shadow-xs sm:p-6 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="h-5 w-5 text-[var(--agent-da-accent)]" />
              <div>
                <h3 className="text-lg font-bold text-[var(--text-primary)]">
                  Devil&apos;s Advocate Risk Analysis
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Issues detected during independent quality review, along with
                  severity ratings and recommended corrections.
                </p>
              </div>
            </div>
            <OrchestrationStatusBadge status={plan.orchestrationStatus} />
          </div>

          {plan.risks.length === 0 ? (
            <div className="mt-5 flex flex-col items-start gap-2 rounded-lg border border-[#86EFAC] bg-[#F6FCF8] p-5 text-sm text-[#14532D] dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200 sm:flex-row sm:items-center">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <div>
                <p className="font-semibold">
                  Devil&apos;s Advocate Review Passed — Zero Open Risks Detected
                </p>
                <p className="mt-0.5 text-xs opacity-90">
                  No unresolved budget overruns, schedule overlaps, or missing
                  critical arrangements remain in the final reviewed plan.
                </p>
              </div>
            </div>
          ) : (
            <div className="mt-5 space-y-3">
              {plan.risks.map((risk) => {
                const isCritical = risk.severity === "Critical";
                return (
                  <div
                    key={risk.id}
                    className={`rounded-lg border p-4 ${
                      isCritical
                        ? "border-[#B91C1C] bg-[#FEF2F2] dark:border-red-700 dark:bg-red-950/50"
                        : "border-[var(--border-default)] bg-[var(--bg-subtle)]"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <SeverityBadge severity={risk.severity} />
                        <span className="rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                          {risk.category}
                        </span>
                        <h4 className="text-sm font-bold text-[var(--text-primary)]">
                          {risk.title}
                        </h4>
                      </div>

                      <select
                        value={risk.status}
                        onChange={(e) =>
                          handleRiskStatusChange(
                            risk.id,
                            e.target.value as RiskStatus
                          )
                        }
                        aria-label={`Review status for ${risk.title}`}
                        className="no-print rounded border border-[var(--border-input)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)]"
                      >
                        {RISK_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>

                    <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {risk.explanation}
                    </p>
                    <div className="mt-2.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]">
                      <span className="font-semibold text-[#166534] dark:text-emerald-300">
                        Recommended Correction:{" "}
                      </span>
                      {risk.suggestedSolution}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: AGENT ACTIVITY + CHANGE HISTORY */}
      {activeTab === "activity" && (
        <div className="space-y-6 print:hidden">
          <ChangeHistoryPanel
            entries={plan.changeHistory ?? []}
            canUndo={canUndo}
            onUndo={onUndo}
          />

          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
              <div className="flex items-center gap-2.5">
                <Sparkles className="h-5 w-5 text-[var(--agent-mm-accent)]" />
                <div>
                  <h3 className="text-lg font-bold text-[var(--text-primary)]">
                    Chronological Agent Execution Log
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    Genuine backend execution records across Mastermind,
                    Workhorse, and Devil&apos;s Advocate (
                    {plan.reviewCyclesCompleted} review cycle(s)). Raw JSON
                    stays collapsed by default.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {promptStudioUnlocked ? (
                  <button
                    type="button"
                    onClick={onOpenPromptStudio}
                    className="no-print inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--agent-mm-border)] bg-[var(--agent-mm-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--agent-mm-accent)] transition hover:opacity-90"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Customize Agent Prompts
                  </button>
                ) : (
                  <span
                    title={promptLockReason}
                    className="no-print inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)]"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Prompt Studio Locked
                  </span>
                )}
                <OrchestrationStatusBadge status={plan.orchestrationStatus} />
              </div>
            </div>

            {plan.agentActivity.length === 0 ? (
              <div className="mt-5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
                No execution records logged for this plan yet.
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                {plan.agentActivity.map((entry) => {
                  const isExpanded = Boolean(expandedLogIds[entry.id]);
                  const daPayload =
                    entry.agent === "Devil's Advocate"
                      ? (entry.rawPayload as DevilsAdvocateOutput | undefined)
                      : undefined;

                  return (
                    <div
                      key={entry.id}
                      className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[var(--text-muted)]">
                            STEP {entry.stepOrder}
                          </span>
                          <AgentBadge agent={entry.agent} />
                          {entry.cycle > 0 && (
                            <span className="rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                              Cycle {entry.cycle}
                            </span>
                          )}
                          <OrchestrationStatusBadge status={entry.status} />
                          {entry.validationStatus && (
                            <span className="rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                              Validation: {entry.validationStatus}
                            </span>
                          )}
                          {entry.handoffTo && (
                            <span className="rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
                              Handoff → {entry.handoffTo}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 font-mono text-[11px] text-[var(--text-muted)]">
                          <span>{formatDisplayTimestamp(entry.timestamp)}</span>
                          <span>{entry.durationMs}ms</span>
                        </div>
                      </div>

                      <h4 className="mt-2 text-sm font-bold text-[var(--text-primary)]">
                        {entry.headline}
                      </h4>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        {entry.summary}
                      </p>

                      {entry.sectionsCorrected &&
                        entry.sectionsCorrected.length > 0 && (
                          <p className="mt-1.5 text-xs text-[var(--agent-wh-accent)]">
                            <strong>Sections Corrected:</strong>{" "}
                            {entry.sectionsCorrected.join(", ")}
                          </p>
                        )}

                      {daPayload && daPayload.issuesFound?.length > 0 && (
                        <div className="mt-2.5 rounded-md border border-[var(--agent-da-border)] bg-[var(--agent-da-bg)] p-2.5 text-xs text-[var(--text-secondary)]">
                          <span className="font-semibold text-[var(--agent-da-accent)]">
                            Review Feedback Sent to Workhorse:{" "}
                          </span>
                          {daPayload.issuesFound
                            .map((i) => `[${i.severity}] ${i.title}`)
                            .join(" • ")}
                        </div>
                      )}

                      {entry.highlights.length > 0 && (
                        <ul className="mt-2.5 space-y-1 text-xs text-[var(--text-secondary)]">
                          {entry.highlights.map((h, idx) => (
                            <li key={idx} className="flex items-start gap-1.5">
                              <span className="text-[var(--text-muted)]">
                                •
                              </span>
                              <span>{h}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {(entry.rawPayload !== undefined ||
                        entry.inputReceived !== undefined) && (
                        <div className="no-print mt-3">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedLogIds((prev) => ({
                                ...prev,
                                [entry.id]: !isExpanded,
                              }))
                            }
                            className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#2E47A3] hover:underline dark:text-[#93C5FD]"
                          >
                            <Code2 className="h-3.5 w-3.5" />
                            {isExpanded ? (
                              <>
                                <ChevronUp className="h-3.5 w-3.5" />
                                Hide Raw JSON Payload
                              </>
                            ) : (
                              <>
                                <ChevronDown className="h-3.5 w-3.5" />
                                Show Raw JSON Payload
                              </>
                            )}
                          </button>

                          {isExpanded && (
                            <pre className="mt-2 max-h-64 overflow-auto rounded-md border border-[var(--border-default)] bg-[var(--bg-code)] p-3 font-mono text-[11px] text-[var(--text-code)]">
                              {JSON.stringify(
                                {
                                  inputReceived: entry.inputReceived ?? null,
                                  output:
                                    entry.rawOutput ?? entry.rawPayload ?? null,
                                },
                                null,
                                2
                              )}
                            </pre>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
