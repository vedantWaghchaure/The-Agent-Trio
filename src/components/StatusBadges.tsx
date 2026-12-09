"use client";

import {
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Database,
  Hammer,
  HardDrive,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  AgentPanelStatus,
  HeaderStatusBadge,
} from "@/lib/agent-insights";
import {
  AgentName,
  EngineMode,
  OrchestrationStatus,
  PersistenceSource,
  PriorityLevel,
  RiskSeverity,
} from "@/types/event-plan";

export function AgentPanelStatusBadge({
  status,
}: {
  status: AgentPanelStatus | "Skipped";
}) {
  const map: Record<
    AgentPanelStatus | "Skipped",
    { cls: string; icon: React.ReactNode }
  > = {
    Waiting: {
      cls: "border-stone-300 bg-stone-100 text-stone-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
      icon: <Clock className="h-3 w-3" />,
    },
    Running: {
      cls: "border-[#C7D2FE] bg-[#EEF2FF] text-[#2E47A3] dark:border-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200",
      icon: <Loader2 className="h-3 w-3 animate-spin" />,
    },
    Completed: {
      cls: "border-[#99F6E4] bg-[#F0FDFA] text-[#0F766E] dark:border-teal-700 dark:bg-teal-950/60 dark:text-teal-200",
      icon: <CheckCircle2 className="h-3 w-3" />,
    },
    "Needs Correction": {
      cls: "border-[#FCD34D] bg-[#FFFBEB] text-[#B45309] dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200",
      icon: <RefreshCw className="h-3 w-3" />,
    },
    Approved: {
      cls: "border-[#86EFAC] bg-[#DCFCE7] text-[#14532D] dark:border-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-200",
      icon: <CheckCircle2 className="h-3 w-3" />,
    },
    Failed: {
      cls: "border-[#FCA5A5] bg-[#FEE2E2] text-[#991B1B] dark:border-red-700 dark:bg-red-950/70 dark:text-red-200",
      icon: <XCircle className="h-3 w-3" />,
    },
    Skipped: {
      cls: "border-stone-200 bg-stone-50 text-stone-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400",
      icon: <CheckCircle2 className="h-3 w-3" />,
    },
  };
  const cfg = map[status];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${cfg.cls}`}
    >
      {cfg.icon}
      {status}
    </span>
  );
}

export function DashboardHeaderStatusBadge({
  status,
}: {
  status: HeaderStatusBadge;
}) {
  const map: Record<HeaderStatusBadge, { cls: string; icon: React.ReactNode }> =
    {
      Planning: {
        cls: "border-[#DDD6FE] bg-[#F5F3FF] text-[#6D28D9] dark:border-violet-700 dark:bg-violet-950/70 dark:text-violet-200",
        icon: <BrainCircuit className="h-3.5 w-3.5" />,
      },
      "In Progress": {
        cls: "border-[#99F6E4] bg-[#F0FDFA] text-[#0F766E] dark:border-teal-700 dark:bg-teal-950/70 dark:text-teal-200",
        icon: <Hammer className="h-3.5 w-3.5" />,
      },
      "Under Review": {
        cls: "border-[#FCD34D] bg-[#FFFBEB] text-[#B45309] dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-200",
        icon: <ShieldAlert className="h-3.5 w-3.5" />,
      },
      Approved: {
        cls: "border-[#86EFAC] bg-[#DCFCE7] text-[#14532D] dark:border-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-200",
        icon: <CheckCircle2 className="h-3.5 w-3.5" />,
      },
      "Needs Attention": {
        cls: "border-[#FCA5A5] bg-[#FEF2F2] text-[#B91C1C] dark:border-red-700 dark:bg-red-950/70 dark:text-red-200",
        icon: <AlertTriangle className="h-3.5 w-3.5" />,
      },
      Completed: {
        cls: "border-[#86EFAC] bg-[#166534] text-white dark:border-emerald-600 dark:bg-emerald-700",
        icon: <CheckCircle2 className="h-3.5 w-3.5" />,
      },
    };
  const cfg = map[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${cfg.cls}`}
    >
      {cfg.icon}
      {status}
    </span>
  );
}

export function OrchestrationStatusBadge({
  status,
}: {
  status: OrchestrationStatus;
}) {
  const styles: Record<
    OrchestrationStatus,
    { bg: string; icon: React.ReactNode }
  > = {
    Planning: {
      bg: "bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE] dark:bg-violet-950/70 dark:text-violet-200 dark:border-violet-700",
      icon: <BrainCircuit className="h-3.5 w-3.5" />,
    },
    Executing: {
      bg: "bg-[#F0FDFA] text-[#0F766E] border-[#99F6E4] dark:bg-teal-950/70 dark:text-teal-200 dark:border-teal-700",
      icon: <Hammer className="h-3.5 w-3.5" />,
    },
    Reviewing: {
      bg: "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A] dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700",
      icon: <ShieldAlert className="h-3.5 w-3.5" />,
    },
    "Needs Correction": {
      bg: "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A] dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700",
      icon: <RefreshCw className="h-3.5 w-3.5" />,
    },
    Approved: {
      bg: "bg-[#DCFCE7] text-[#14532D] border-[#86EFAC] dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-700",
      icon: <CheckCircle2 className="h-3.5 w-3.5" />,
    },
    "Completed With Warnings": {
      bg: "bg-[#FEF3C7] text-[#92400E] border-[#FCD34D] dark:bg-amber-950/80 dark:text-amber-200 dark:border-amber-600",
      icon: <AlertTriangle className="h-3.5 w-3.5" />,
    },
    Failed: {
      bg: "bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5] dark:bg-red-950/70 dark:text-red-200 dark:border-red-700",
      icon: <XCircle className="h-3.5 w-3.5" />,
    },
  };

  const s = styles[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight ${s.bg}`}
    >
      {s.icon}
      {status}
    </span>
  );
}

export function AgentBadge({ agent }: { agent: AgentName }) {
  const map: Record<AgentName, string> = {
    Mastermind:
      "bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE] dark:bg-violet-950/70 dark:text-violet-200 dark:border-violet-700",
    Workhorse:
      "bg-[#F0FDFA] text-[#0F766E] border-[#99F6E4] dark:bg-teal-950/70 dark:text-teal-200 dark:border-teal-700",
    "Devil's Advocate":
      "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A] dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700",
    System:
      "bg-stone-100 text-stone-700 border-stone-300 dark:bg-zinc-800 dark:text-zinc-200 dark:border-zinc-700",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold ${map[agent]}`}
    >
      {agent}
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: RiskSeverity }) {
  const map: Record<RiskSeverity, string> = {
    Critical:
      "bg-[#B91C1C] text-white border-[#991B1B] dark:bg-red-700 dark:border-red-600",
    High: "bg-[#FEF2F2] text-[#B91C1C] border-[#FCA5A5] dark:bg-red-950/70 dark:text-red-200 dark:border-red-700",
    Medium:
      "bg-[#FFFBEB] text-[#B45309] border-[#FCD34D] dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700",
    Low: "bg-stone-100 text-stone-700 border-stone-300 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700",
  };
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${map[severity]}`}
    >
      {severity}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: PriorityLevel }) {
  const map: Record<PriorityLevel, string> = {
    Critical:
      "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA] dark:bg-red-950/70 dark:text-red-200 dark:border-red-700",
    High: "bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA] dark:bg-orange-950/70 dark:text-orange-200 dark:border-orange-700",
    Medium:
      "bg-[#EEF2FF] text-[#2E47A3] border-[#C7D2FE] dark:bg-indigo-950/70 dark:text-indigo-200 dark:border-indigo-700",
    Low: "bg-stone-100 text-stone-600 border-stone-300 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700",
  };
  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium ${map[priority]}`}
    >
      {priority}
    </span>
  );
}

export function ModeAndStorageBadges({
  mode,
  persistenceSource,
}: {
  mode: EngineMode;
  persistenceSource: PersistenceSource;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {mode === "live-ai" ? (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-[#C7D2FE] bg-[#EEF2FF] px-2.5 py-1 text-xs font-medium text-[#2E47A3] dark:border-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200">
          <Sparkles className="h-3.5 w-3.5" />
          Live Gemini AI
        </span>
      ) : mode === "fallback-demo" ? (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-[#FCD34D] bg-[#FFFBEB] px-2.5 py-1 text-xs font-medium text-[#92400E] dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-200">
          <AlertTriangle className="h-3.5 w-3.5" />
          Fallback Demo Engine (AI Unavailable)
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]">
          <ClipboardCheck className="h-3.5 w-3.5" />
          Demo Engine (Deterministic)
        </span>
      )}

      {persistenceSource === "supabase" ? (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-[#BBF7D0] bg-[#ECFDF5] px-2.5 py-1 text-xs font-medium text-[#166534] dark:border-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-200">
          <Database className="h-3.5 w-3.5" />
          Supabase PostgreSQL
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]">
          <HardDrive className="h-3.5 w-3.5" />
          Local Browser Storage (Demo Persistence)
        </span>
      )}
    </div>
  );
}
