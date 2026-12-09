"use client";

import {
  ArrowRight,
  Brain,
  CheckCircle2,
  RefreshCw,
  Settings,
  ShieldCheck,
} from "lucide-react";

interface LandingSectionProps {
  onStartPlanning: () => void;
}

export function LandingSection({ onStartPlanning }: LandingSectionProps) {
  return (
    <section className="border-b border-[var(--border-default)] bg-[var(--bg-canvas)]">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
          {/* Left Editorial Hero */}
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-semibold tracking-wide text-[var(--text-secondary)]">
              <span>PromptWars × Syntax Squad</span>
              <span className="opacity-40">•</span>
              <span>Sequential Multi-Agent Architecture</span>
            </div>

            <h1 className="mt-5 font-serif text-4xl leading-[1.08] tracking-tight text-[var(--text-primary)] sm:text-5xl lg:text-[3.4rem]">
              The Agent Trio
            </h1>
            <p className="mt-3 text-lg font-medium text-[#2E47A3] dark:text-[#93C5FD] sm:text-xl">
              Three AI agents. One perfectly planned event.
            </p>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)]">
              A single AI model drafts an event plan and overlooks its own blind
              spots—hidden budget overruns, overlapping stage slots, and missing
              safety checks. The Agent Trio separates planning, execution, and
              adversarial review into three distinct agents with a mandatory
              correction loop before anything reaches your dashboard.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onStartPlanning}
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#14181F] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#262D3B] dark:bg-[#F1EFE9] dark:text-[#111317] dark:hover:bg-white"
              >
                Plan My Event
                <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="#workflow-architecture"
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-3 text-sm font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
              >
                Inspect 3-Agent Pipeline
              </a>
            </div>
          </div>

          {/* Right Workflow Preview Card */}
          <div
            id="workflow-architecture"
            className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 shadow-xs lg:col-span-5"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Live Pipeline Preview
              </span>
              <span className="rounded bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--text-secondary)]">
                Max 3 Review Cycles
              </span>
            </div>

            <ol className="mt-4 space-y-3">
              <li className="flex items-start gap-3 rounded-lg border border-[var(--agent-mm-border)] bg-[var(--agent-mm-bg)] p-3">
                <div className="mt-0.5 rounded-md bg-[#6D28D9] p-1.5 text-white">
                  <Brain className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-[var(--agent-mm-accent)]">
                      1. Mastermind
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Planning & Dependencies
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    Breaks requirements into prioritized stages, task
                    dependencies, owner roles, and backward deadlines.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3 rounded-lg border border-[var(--agent-wh-border)] bg-[var(--agent-wh-bg)] p-3">
                <div className="mt-0.5 rounded-md bg-[#0F766E] p-1.5 text-white">
                  <Settings className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-[var(--agent-wh-accent)]">
                      2. Workhorse
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Execution & INR Budgeting
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    Builds the chronological event-day schedule, 9-category INR
                    budget, preparation checklist, and resource sheet.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3 rounded-lg border border-[var(--agent-da-border)] bg-[var(--agent-da-bg)] p-3">
                <div className="mt-0.5 rounded-md bg-[#B45309] p-1.5 text-white">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-[var(--agent-da-accent)]">
                      3. Devil&apos;s Advocate
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Risk Audit & Gatekeeper
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    Audits budget math, overlaps, per-guest realism, and missing
                    safety tasks. Rejects flawed drafts back to Workhorse.
                  </p>
                </div>
              </li>
            </ol>

            <div className="mt-4 flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <RefreshCw className="h-3.5 w-3.5 text-[var(--agent-da-accent)]" />
                Auto-Correction Loop
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#166534] dark:text-[#6EE7B7]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Verified Dashboard
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
