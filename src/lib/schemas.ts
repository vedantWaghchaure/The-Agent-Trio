import { z } from "zod";
import {
  BUDGET_CATEGORIES,
  CHECKLIST_GROUPS,
  EVENT_TYPES,
  PRIORITY_LEVELS,
  RISK_SEVERITIES,
  RISK_STATUSES,
} from "@/types/event-plan";

export function isValidFutureOrTodayDate(dateString: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
    return false;
  }
  const [year, month, day] = dateString.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return false;
  }
  const now = new Date();
  const todayUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  );
  return parsed.getTime() >= todayUtc;
}

export const eventInputSchema = z.object({
  eventName: z
    .string()
    .trim()
    .max(120, "Event name must be 120 characters or fewer")
    .optional(),
  eventType: z.enum(EVENT_TYPES, {
    message: "Select a valid event type",
  }),
  eventDate: z
    .string()
    .trim()
    .min(1, "Event date is required")
    .refine(isValidFutureOrTodayDate, {
      message: "Enter a valid date today or in the future (YYYY-MM-DD)",
    }),
  totalBudgetInr: z
    .number({ message: "Total budget must be a valid number in INR" })
    .finite("Budget must be finite")
    .positive("Budget must be greater than ₹0")
    .max(1_000_000_000, "Budget exceeds supported upper limit"),
  guestCount: z
    .number({ message: "Guest count must be a valid number" })
    .int("Guest count must be a whole number")
    .min(1, "At least 1 guest is required")
    .max(500_000, "Guest count exceeds supported upper limit"),
  location: z.string().trim().max(160).optional(),
  venueInfo: z.string().trim().max(240).optional(),
  durationHours: z
    .number()
    .min(1, "Duration must be at least 1 hour")
    .max(168, "Duration cannot exceed 168 hours (7 days)")
    .optional(),
  specialRequirements: z.string().trim().max(600).optional(),
  foodPreferences: z.string().trim().max(200).optional(),
  additionalInstructions: z.string().trim().max(800).optional(),
});

export const mastermindTaskSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  stage: z.string().min(1),
  priority: z.enum(PRIORITY_LEVELS),
  dependencies: z.array(z.string()),
  suggestedDeadline: z.string().min(1),
  daysBeforeEvent: z.number().int().min(0),
  ownerRole: z.string().min(1),
});

export const mastermindOutputSchema = z.object({
  eventTitle: z.string().min(1),
  eventObjectives: z.array(z.string().min(1)).min(1),
  preparationStages: z
    .array(
      z.object({
        name: z.string().min(1),
        objective: z.string().min(1),
        timeframe: z.string().min(1),
      })
    )
    .min(1),
  tasks: z.array(mastermindTaskSchema).min(3),
  planningAssumptions: z.array(z.string().min(1)).min(1),
});

export const scheduleItemSchema = z.object({
  id: z.string().min(1),
  startTime: z.string().min(1),
  endTime: z.string().min(1),
  activity: z.string().min(1),
  description: z.string().min(1),
  responsibleTeam: z.string().min(1),
  requiredResources: z.array(z.string()),
});

export const budgetCategoryInputSchema = z.object({
  id: z.string().optional(),
  category: z.string().min(1),
  allocatedAmount: z.number().finite().min(0),
  estimatedExpense: z.number().finite().min(0),
  notes: z.string(),
});

export const checklistItemSchema = z.object({
  id: z.string().min(1),
  group: z.enum(CHECKLIST_GROUPS),
  title: z.string().min(1),
  description: z.string().min(1),
  priority: z.enum(PRIORITY_LEVELS),
  deadline: z.string().min(1),
  completed: z.boolean(),
  sourceTaskId: z.string().optional(),
});

export const workhorseOutputSchema = z.object({
  eventName: z.string().min(1),
  schedule: z.array(scheduleItemSchema).min(3),
  budget: z.array(budgetCategoryInputSchema).min(3),
  checklist: z.array(checklistItemSchema).min(5),
  resourceRequirements: z.array(z.string().min(1)).min(1),
  executionNotes: z.array(z.string().min(1)).min(1),
});

export const reviewIssueSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  severity: z.enum(RISK_SEVERITIES),
  category: z.enum([
    "Budget",
    "Schedule",
    "Checklist",
    "Logistics",
    "Safety",
    "Feasibility",
  ]),
  explanation: z.string().min(1),
  suggestedSolution: z.string().min(1),
  affectedTasks: z.array(z.string()),
  status: z.enum(RISK_STATUSES),
});

export const devilsAdvocateOutputSchema = z.object({
  approvalStatus: z.enum(["Approved", "Needs Correction"]),
  summary: z.string().min(1),
  issuesFound: z.array(reviewIssueSchema),
  tasksToRegenerate: z.array(z.string()),
  strengths: z.array(z.string()),
});

export const REQUIRED_BUDGET_CATEGORIES = BUDGET_CATEGORIES;
