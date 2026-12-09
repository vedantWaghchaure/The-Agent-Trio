export const EVENT_TYPES = [
  "College Fest",
  "Workshop",
  "Birthday Party",
  "Conference",
  "Seminar",
  "Wedding",
  "Custom Event",
] as const;

export type EventType = (typeof EVENT_TYPES)[number];

export const ORCHESTRATION_STATUSES = [
  "Planning",
  "Executing",
  "Reviewing",
  "Needs Correction",
  "Approved",
  "Completed With Warnings",
  "Failed",
] as const;

export type OrchestrationStatus = (typeof ORCHESTRATION_STATUSES)[number];

export const PRIORITY_LEVELS = ["Critical", "High", "Medium", "Low"] as const;
export type PriorityLevel = (typeof PRIORITY_LEVELS)[number];

export const CHECKLIST_GROUPS = [
  "Before the event",
  "One week before",
  "One day before",
  "Event day",
  "After the event",
] as const;
export type ChecklistGroup = (typeof CHECKLIST_GROUPS)[number];

export const BUDGET_CATEGORIES = [
  "Venue",
  "Food and refreshments",
  "Decoration",
  "Equipment and technology",
  "Marketing and promotion",
  "Transportation",
  "Entertainment",
  "Miscellaneous",
  "Emergency reserve",
] as const;

export type BudgetCategoryName = (typeof BUDGET_CATEGORIES)[number];

export const RISK_SEVERITIES = ["Critical", "High", "Medium", "Low"] as const;
export type RiskSeverity = (typeof RISK_SEVERITIES)[number];

export const RISK_STATUSES = [
  "Open",
  "Mitigated",
  "Resolved",
  "Unresolved",
] as const;
export type RiskStatus = (typeof RISK_STATUSES)[number];

export type AgentName =
  | "Mastermind"
  | "Workhorse"
  | "Devil's Advocate"
  | "System";

export type EngineMode = "live-ai" | "demo-engine" | "fallback-demo";
export type PersistenceSource = "supabase" | "local-demo";

export interface EventInput {
  eventName?: string;
  eventType: EventType;
  eventDate: string; // YYYY-MM-DD
  totalBudgetInr: number;
  guestCount: number;
  location?: string;
  venueInfo?: string;
  durationHours?: number;
  specialRequirements?: string;
  foodPreferences?: string;
  additionalInstructions?: string;
}

export interface MastermindTask {
  id: string;
  title: string;
  description: string;
  stage: string;
  priority: PriorityLevel;
  dependencies: string[];
  suggestedDeadline: string;
  daysBeforeEvent: number;
  ownerRole: string;
  completed?: boolean;
}

export interface MastermindStage {
  name: string;
  objective: string;
  timeframe: string;
}

export interface MastermindOutput {
  eventTitle: string;
  eventObjectives: string[];
  preparationStages: MastermindStage[];
  tasks: MastermindTask[];
  planningAssumptions: string[];
}

export interface ScheduleItem {
  id: string;
  startTime: string; // HH:MM (24h)
  endTime: string; // HH:MM (24h)
  dayOffset?: number; // 0 = Event Day, 1 = Day +1, etc.
  endDayOffset?: number; // Defaults to dayOffset (or dayOffset + 1 if crossesMidnight)
  crossesMidnight?: boolean;
  timezone?: string; // e.g. "Asia/Kolkata"
  activity: string;
  description: string;
  responsibleTeam: string;
  requiredResources: string[];
  source?: "User" | "Workhorse";
  isUserCreated?: boolean;
  isUserEdited?: boolean;
}

export interface ScheduleConflict {
  id: string;
  type: "overlap" | "invalid-range" | "tight-turnaround";
  severity: "Critical" | "High" | "Medium";
  itemIds: string[];
  message: string;
}

export type ExpenseStageStatus = "Estimated" | "Quoted" | "Approved" | "Paid";

export interface BudgetExpenseItem {
  id: string;
  categoryId: string;
  name: string;
  quantity: number;
  unitCostInr: number;
  estimateInr: number; // Integer: quantity * unitCostInr
  quotationInr: number;
  approvedInr: number;
  actualPaidInr: number;
  status: ExpenseStageStatus;
  notes?: string;
  source?: "User" | "Workhorse";
  isUserCreated?: boolean;
  isUserEdited?: boolean;
}

export interface BudgetCategoryInput {
  id?: string;
  category: string;
  allocatedAmount: number;
  estimatedExpense: number;
  actualExpense?: number;
  quotedAmount?: number;
  approvedAmount?: number;
  expenseItems?: BudgetExpenseItem[];
  notes: string;
  isUserEdited?: boolean;
}

export interface BudgetCategory {
  id: string;
  category: string;
  allocatedAmount: number;
  percentageOfTotal: number;
  estimatedExpense: number;
  quotedAmount: number;
  approvedAmount: number;
  actualExpense: number;
  remainingBalance: number;
  expenseItems: BudgetExpenseItem[];
  notes: string;
  isUserEdited?: boolean;
}

export interface BudgetSummary {
  totalAvailableBudget: number;
  totalAllocated: number;
  totalEstimatedExpense: number;
  totalQuotedExpense: number;
  totalApprovedExpense: number;
  totalActualExpense: number;
  hasActualExpenses: boolean;
  remainingBudget: number;
  remainingActualBudget: number;
  unallocatedFunds: number;
  allocatedPercentage: number;
  emergencyReserveAllocated: number;
  emergencyReservePercentage: number;
  projectedPerGuestCost: number;
  availablePerGuestCeiling: number;
  isAllocatedOverBudget: boolean;
  isExpenseOverBudget: boolean;
  isActualOverBudget: boolean;
  overBudgetAmount: number;
  isReconciled: boolean;
}

export interface ChecklistItem {
  id: string;
  group: ChecklistGroup;
  title: string;
  description: string;
  priority: PriorityLevel;
  deadline: string;
  completed: boolean;
  sourceTaskId?: string;
  isUserCreated?: boolean;
  isUserEdited?: boolean;
}

export interface WorkhorseOutput {
  eventName: string;
  schedule: ScheduleItem[];
  budget: BudgetCategoryInput[];
  checklist: ChecklistItem[];
  resourceRequirements: string[];
  executionNotes: string[];
}

export interface ReviewIssue {
  id: string;
  title: string;
  severity: RiskSeverity;
  category: "Budget" | "Schedule" | "Checklist" | "Logistics" | "Safety" | "Feasibility";
  explanation: string;
  suggestedSolution: string;
  affectedTasks: string[];
  status: RiskStatus;
}

export interface DevilsAdvocateOutput {
  approvalStatus: "Approved" | "Needs Correction";
  summary: string;
  issuesFound: ReviewIssue[];
  tasksToRegenerate: string[];
  strengths: string[];
}

export interface AgentActivityEntry {
  id: string;
  stepOrder: number;
  agent: AgentName;
  cycle: number;
  status: OrchestrationStatus;
  timestamp: string;
  durationMs: number;
  headline: string;
  summary: string;
  highlights: string[];
  validationStatus?: "Passed" | "Failed" | "Fallback";
  handoffTo?: string;
  sectionsCorrected?: string[];
  reviewFeedback?: string[];
  inputReceived?: unknown;
  rawOutput?: unknown;
  rawPayload?: unknown;
}

export type ChangeActor =
  | "User"
  | "Mastermind"
  | "Workhorse"
  | "Devil's Advocate"
  | "System";

export interface ChangeLogEntry {
  id: string;
  timestamp: string;
  actor: ChangeActor;
  section:
    | "Plan"
    | "Budget"
    | "Schedule"
    | "Checklist"
    | "Tasks"
    | "Risks"
    | "Regeneration";
  action: string;
  previousValue?: string;
  updatedValue?: string;
}

export interface EventPlanRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  timezone?: string;
  mode: EngineMode;
  modeReason: string;
  persistenceSource: PersistenceSource;
  orchestrationStatus: OrchestrationStatus;
  reviewCyclesCompleted: number;
  maxReviewCycles: number;
  input: EventInput;
  eventName: string;
  mastermind: MastermindOutput;
  schedule: ScheduleItem[];
  scheduleConflicts: ScheduleConflict[];
  budget: BudgetCategory[];
  budgetSummary: BudgetSummary;
  checklist: ChecklistItem[];
  risks: ReviewIssue[];
  resources: string[];
  executionNotes: string[];
  agentActivity: AgentActivityEntry[];
  changeHistory?: ChangeLogEntry[];
}

export interface OrchestrationProgressEvent {
  type: "status" | "agent_log" | "complete" | "error";
  status?: OrchestrationStatus;
  cycle?: number;
  maxCycles?: number;
  agent?: AgentName;
  message?: string;
  log?: AgentActivityEntry;
  plan?: EventPlanRecord;
  error?: string;
}
