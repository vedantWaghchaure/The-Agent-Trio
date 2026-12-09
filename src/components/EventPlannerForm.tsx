"use client";

import { useState } from "react";
import {
  AlertCircle,
  Calendar,
  Clock,
  Cpu,
  IndianRupee,
  Loader2,
  MapPin,
  Sparkles,
  Users,
  Utensils,
} from "lucide-react";
import { formatINR } from "@/lib/calculations";
import { eventInputSchema } from "@/lib/schemas";
import { EVENT_TYPES, EventInput, EventType } from "@/types/event-plan";

interface EventPlannerFormProps {
  liveAiAvailable: boolean;
  isSubmitting: boolean;
  onSubmit: (input: EventInput, preferDemoMode: boolean) => Promise<void>;
}

function futureDateString(daysAhead: number): string {
  const dt = new Date(Date.now() + daysAhead * 86_400_000);
  return dt.toISOString().slice(0, 10);
}

const DEMO_PRESETS: Array<{
  label: string;
  badge: string;
  values: EventInput;
}> = [
  {
    label: "College Fest (450 Guests)",
    badge: "₹4,50,000",
    values: {
      eventName: "SyntaxFest 2027 — Annual Tech & Cultural Fest",
      eventType: "College Fest",
      eventDate: futureDateString(24),
      totalBudgetInr: 450000,
      guestCount: 450,
      location: "Bengaluru, Karnataka",
      venueInfo: "Main Campus Auditorium & Open Quad",
      durationHours: 9,
      foodPreferences: "Vegetarian Lunch Boxes + Evening High Tea",
      specialRequirements:
        "Stage PA with 4 wireless mics, backup DG power, and QR check-in desk",
      additionalInstructions:
        "Include prize distribution and evening live band slot.",
    },
  },
  {
    label: "Hands-On AI Workshop (80 Guests)",
    badge: "₹65,000",
    values: {
      eventName: "Applied Agentic Systems Bootcamp",
      eventType: "Workshop",
      eventDate: futureDateString(14),
      totalBudgetInr: 65000,
      guestCount: 80,
      location: "Pune, Maharashtra",
      venueInfo: "Co-working Innovation Hall (Indoor)",
      durationHours: 5,
      foodPreferences: "Working Lunch + Two Coffee Breaks (Veg)",
      specialRequirements: "High-speed Wi-Fi and power strips on every table",
      additionalInstructions: "Keep afternoon focused on mentored team builds.",
    },
  },
  {
    label: "Tight-Budget Stress Test (300 Guests)",
    badge: "₹55,000",
    values: {
      eventName: "Grand Community Wedding Reception",
      eventType: "Wedding",
      eventDate: futureDateString(7),
      totalBudgetInr: 55000,
      guestCount: 300,
      location: "Jaipur, Rajasthan",
      venueInfo: "Community Banquet Lawn",
      durationHours: 6,
      foodPreferences: "Full Dinner Buffet (Veg + Sweets)",
      specialRequirements: "Live DJ and floral mandap stage",
      additionalInstructions:
        "Test whether Devil's Advocate catches unrealistic per-guest INR budget.",
    },
  },
];

export function EventPlannerForm({
  liveAiAvailable,
  isSubmitting,
  onSubmit,
}: EventPlannerFormProps) {
  const [eventName, setEventName] = useState("");
  const [eventType, setEventType] = useState<EventType>("College Fest");
  const [eventDate, setEventDate] = useState(futureDateString(21));
  const [totalBudgetStr, setTotalBudgetStr] = useState("250000");
  const [guestCountStr, setGuestCountStr] = useState("200");
  const [location, setLocation] = useState("");
  const [venueInfo, setVenueInfo] = useState("");
  const [durationStr, setDurationStr] = useState("6");
  const [foodPreferences, setFoodPreferences] = useState("");
  const [specialRequirements, setSpecialRequirements] = useState("");
  const [additionalInstructions, setAdditionalInstructions] = useState("");
  const [preferDemoMode, setPreferDemoMode] = useState(!liveAiAvailable);
  const [showOptional, setShowOptional] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const parsedBudgetPreview = Number(totalBudgetStr);
  const todayIso = new Date().toISOString().slice(0, 10);

  const applyPreset = (preset: EventInput) => {
    setEventName(preset.eventName ?? "");
    setEventType(preset.eventType);
    setEventDate(preset.eventDate);
    setTotalBudgetStr(String(preset.totalBudgetInr));
    setGuestCountStr(String(preset.guestCount));
    setLocation(preset.location ?? "");
    setVenueInfo(preset.venueInfo ?? "");
    setDurationStr(preset.durationHours ? String(preset.durationHours) : "");
    setFoodPreferences(preset.foodPreferences ?? "");
    setSpecialRequirements(preset.specialRequirements ?? "");
    setAdditionalInstructions(preset.additionalInstructions ?? "");
    setShowOptional(true);
    setErrors({});
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const rawBudget = totalBudgetStr.trim() === "" ? NaN : Number(totalBudgetStr);
    const rawGuests = guestCountStr.trim() === "" ? NaN : Number(guestCountStr);
    const rawDuration =
      durationStr.trim() === "" ? undefined : Number(durationStr);

    const candidate: EventInput = {
      eventName: eventName.trim() || undefined,
      eventType,
      eventDate: eventDate.trim(),
      totalBudgetInr: rawBudget,
      guestCount: rawGuests,
      location: location.trim() || undefined,
      venueInfo: venueInfo.trim() || undefined,
      durationHours:
        rawDuration !== undefined && !Number.isNaN(rawDuration)
          ? rawDuration
          : undefined,
      foodPreferences: foodPreferences.trim() || undefined,
      specialRequirements: specialRequirements.trim() || undefined,
      additionalInstructions: additionalInstructions.trim() || undefined,
    };

    const result = eventInputSchema.safeParse(candidate);
    if (!result.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const key = String(issue.path[0] || "form");
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    await onSubmit(result.data, preferDemoMode);
  };

  const inputCls =
    "w-full rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#2E47A3] focus:outline-none dark:focus:border-[#60A5FA]";

  return (
    <div
      id="event-planner-form"
      className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 shadow-xs sm:p-7"
    >
      <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
            Configure Your Event Brief
          </h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Enter core constraints below. Mastermind, Workhorse, and Devil&apos;s
            Advocate will collaborate sequentially.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-2 text-xs">
          {liveAiAvailable ? (
            <label className="flex cursor-pointer items-center gap-2 font-medium text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={!preferDemoMode}
                onChange={(e) => setPreferDemoMode(!e.target.checked)}
                className="h-4 w-4 rounded border-[var(--border-input)] accent-[#2E47A3]"
              />
              <Sparkles className="h-3.5 w-3.5 text-[#2E47A3] dark:text-[#93C5FD]" />
              <span>Use Live Gemini AI</span>
            </label>
          ) : (
            <div className="flex items-center gap-1.5 text-[var(--text-secondary)]">
              <Cpu className="h-3.5 w-3.5 text-[#2E47A3] dark:text-[#93C5FD]" />
              <span>
                Demo Engine Active{" "}
                <span className="text-[var(--text-muted)]">
                  (No server API key)
                </span>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Quick Demo Presets */}
      <div className="mt-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Quick Competition Demo Presets
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {DEMO_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => applyPreset(preset.values)}
              disabled={isSubmitting}
              className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[#2E47A3] hover:bg-[var(--bg-hover)] disabled:opacity-50"
            >
              <span>{preset.label}</span>
              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                {preset.badge}
              </span>
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
        {/* Required Fields Grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="eventType"
              className="block text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]"
            >
              Event Type <span className="text-[#B91C1C] dark:text-red-400">*</span>
            </label>
            <select
              id="eventType"
              value={eventType}
              onChange={(e) => setEventType(e.target.value as EventType)}
              className={`mt-1.5 py-2.5 ${inputCls}`}
            >
              {EVENT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
            {errors.eventType && (
              <p className="mt-1 text-xs text-[#B91C1C] dark:text-red-300">
                {errors.eventType}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="eventDate"
              className="block text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]"
            >
              Event Date <span className="text-[#B91C1C] dark:text-red-400">*</span>
            </label>
            <div className="relative mt-1.5">
              <Calendar className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[var(--text-muted)]" />
              <input
                id="eventDate"
                type="date"
                min={todayIso}
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className={`${inputCls} pl-9`}
              />
            </div>
            {errors.eventDate && (
              <p className="mt-1 text-xs text-[#B91C1C] dark:text-red-300">
                {errors.eventDate}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="totalBudgetInr"
              className="block text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]"
            >
              Total Budget (INR) <span className="text-[#B91C1C] dark:text-red-400">*</span>
            </label>
            <div className="relative mt-1.5">
              <IndianRupee className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[var(--text-muted)]" />
              <input
                id="totalBudgetInr"
                type="number"
                min={1}
                step={500}
                placeholder="250000"
                value={totalBudgetStr}
                onChange={(e) => setTotalBudgetStr(e.target.value)}
                className={`${inputCls} pl-9 font-mono`}
              />
            </div>
            {Number.isFinite(parsedBudgetPreview) && parsedBudgetPreview > 0 ? (
              <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
                {formatINR(parsedBudgetPreview)}
              </p>
            ) : null}
            {errors.totalBudgetInr && (
              <p className="mt-1 text-xs text-[#B91C1C] dark:text-red-300">
                {errors.totalBudgetInr}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="guestCount"
              className="block text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]"
            >
              Number of Guests <span className="text-[#B91C1C] dark:text-red-400">*</span>
            </label>
            <div className="relative mt-1.5">
              <Users className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[var(--text-muted)]" />
              <input
                id="guestCount"
                type="number"
                min={1}
                step={1}
                placeholder="200"
                value={guestCountStr}
                onChange={(e) => setGuestCountStr(e.target.value)}
                className={`${inputCls} pl-9 font-mono`}
              />
            </div>
            {errors.guestCount && (
              <p className="mt-1 text-xs text-[#B91C1C] dark:text-red-300">
                {errors.guestCount}
              </p>
            )}
          </div>
        </div>

        {/* Event Name + Optional Toggle */}
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label
              htmlFor="eventName"
              className="block text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]"
            >
              Event Name (Optional)
            </label>
            <input
              id="eventName"
              type="text"
              placeholder="e.g., Horizon Tech Summit 2027"
              value={eventName}
              onChange={(e) => setEventName(e.target.value)}
              className={`mt-1.5 ${inputCls}`}
            />
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => setShowOptional((prev) => !prev)}
              className="w-full cursor-pointer rounded-lg border border-[var(--border-input)] bg-[var(--bg-subtle)] px-3 py-2 text-sm font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
            >
              {showOptional
                ? "Hide Optional Details"
                : "+ Add Venue, Food & Notes"}
            </button>
          </div>
        </div>

        {showOptional && (
          <div className="grid gap-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label
                htmlFor="location"
                className="block text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]"
              >
                Event Location
              </label>
              <div className="relative mt-1.5">
                <MapPin className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[var(--text-muted)]" />
                <input
                  id="location"
                  type="text"
                  placeholder="City or campus"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className={`${inputCls} pl-9`}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="venueInfo"
                className="block text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]"
              >
                Venue Information
              </label>
              <input
                id="venueInfo"
                type="text"
                placeholder="Indoor auditorium, lawn, hotel hall..."
                value={venueInfo}
                onChange={(e) => setVenueInfo(e.target.value)}
                className={`mt-1.5 ${inputCls}`}
              />
            </div>

            <div>
              <label
                htmlFor="durationHours"
                className="block text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]"
              >
                Event Duration (Hours)
              </label>
              <div className="relative mt-1.5">
                <Clock className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[var(--text-muted)]" />
                <input
                  id="durationHours"
                  type="number"
                  min={1}
                  max={168}
                  value={durationStr}
                  onChange={(e) => setDurationStr(e.target.value)}
                  className={`${inputCls} pl-9 font-mono`}
                />
              </div>
              {errors.durationHours && (
                <p className="mt-1 text-xs text-[#B91C1C] dark:text-red-300">
                  {errors.durationHours}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="foodPreferences"
                className="block text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]"
              >
                Food Preferences
              </label>
              <div className="relative mt-1.5">
                <Utensils className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[var(--text-muted)]" />
                <input
                  id="foodPreferences"
                  type="text"
                  placeholder="Veg Buffet, High Tea, Jain, No Food..."
                  value={foodPreferences}
                  onChange={(e) => setFoodPreferences(e.target.value)}
                  className={`${inputCls} pl-9`}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="specialRequirements"
                className="block text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]"
              >
                Special Requirements
              </label>
              <input
                id="specialRequirements"
                type="text"
                placeholder="Wheelchair access, live stream, security..."
                value={specialRequirements}
                onChange={(e) => setSpecialRequirements(e.target.value)}
                className={`mt-1.5 ${inputCls}`}
              />
            </div>

            <div>
              <label
                htmlFor="additionalInstructions"
                className="block text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]"
              >
                Additional Instructions
              </label>
              <input
                id="additionalInstructions"
                type="text"
                placeholder="Any extra constraints for the agents"
                value={additionalInstructions}
                onChange={(e) => setAdditionalInstructions(e.target.value)}
                className={`mt-1.5 ${inputCls}`}
              />
            </div>
          </div>
        )}

        {Object.keys(errors).length > 0 && (
          <div className="flex items-start gap-2 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B] dark:border-red-700 dark:bg-red-950/60 dark:text-red-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Please fix the highlighted validation errors before running the
              three-agent planner.
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
          <p className="text-xs text-[var(--text-muted)]">
            All INR totals, schedule overlaps, dependencies, and safety
            checklists are verified programmatically after agent generation.
          </p>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#2E47A3] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#233780] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Running Agent Trio...
              </>
            ) : (
              "Generate Verified Event Plan"
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
