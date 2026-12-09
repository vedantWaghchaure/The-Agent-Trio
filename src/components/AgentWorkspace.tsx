"use client";

import { useState } from "react";
import {
  Brain,
  ChevronDown,
  ChevronUp,
  Code2,
  Lock,
  Settings,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import {
  AgentWorkspaceSnapshot,
  deriveAgentWorkspaceFromPlan,
} from "@/lib/agent-insights";
import { AgentName, EventPlanRecord } from "@/types/event-plan";
import { AgentPanelStatusBadge } from "./StatusBadges";

interface AgentWorkspaceProps {
  plan?: EventPlanRecord;
  liveSnapshot?: AgentWorkspaceSnapshot;
  promptStudioUnlocked?: boolean;
  onOpenPromptStudio?: () => void;
  lockReason?: string;
}

function formatShortTime(iso?: string): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function AgentWorkspace({
  plan,
  liveSnapshot,
  promptStudioUnlocked = false,
  onOpenPromptStudio,
  lockReason,
}: AgentWorkspaceProps) {
  const [selectedAgent, setSelectedAgent] = useState<AgentName | null>(null);
  const [rawJsonVisible, setRawJsonVisible] = useState<Record<string, boolean>>(
    {}
  );

  const snapshot =
    liveSnapshot ?? (plan ? deriveAgentWorkspaceFromPlan(plan) : null);
  if (!snapshot) return null;

  const { mastermind, workhorse, devilsAdvocate } = snapshot;

  const toggleAgent = (agent: AgentName) => {
    setSelectedAgent((prev) => (prev === agent ? null : agent));
  };

  const toggleRawJson = (key: string) => {
    setRawJsonVisible((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <section className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 shadow-xs sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h3 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
            Agent Workspace
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Click any agent panel to inspect actual inputs received, structured
            output, validation results, handoffs, and optional raw JSON.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-muted)]">
            3 Specialized Agents
          </span>

          {onOpenPromptStudio &&
            (promptStudioUnlocked ? (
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
                title={
                  lockReason ||
                  "Prompt Studio unlocks after Devil's Advocate approves this plan."
                }
                className="no-print inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)]"
              >
                <Lock className="h-3.5 w-3.5" />
                Prompt Studio Locked
              </span>
            ))}
        </div>
      </div>

      {onOpenPromptStudio && !promptStudioUnlocked && (
        <div className="no-print mt-4 flex items-start gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          <span>
            <strong className="text-[var(--text-primary)]">
              Why Prompt Studio is locked:
            </strong>{" "}
            {lockReason ||
              "Prompt customization unlocks once Devil's Advocate verifies and approves this event plan with zero Critical/High blocking issues."}
          </span>
        </div>
      )}

      {/* Three Individual Agent Panels */}
      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        {/* AGENT 1: MASTERMIND (Purple) */}
        <button
          type="button"
          onClick={() => toggleAgent("Mastermind")}
          className={`flex cursor-pointer flex-col justify-between rounded-xl border p-4 text-left transition ${
            selectedAgent === "Mastermind"
              ? "border-[#7C3AED] bg-[var(--agent-mm-bg)] ring-1 ring-[#7C3AED]"
              : "border-[var(--agent-mm-border)] bg-[var(--agent-mm-bg)] hover:border-[#8B5CF6]"
          }`}
        >
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="rounded-lg bg-[#6D28D9] p-2 text-white">
                  <Brain className="h-4 w-4" />
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--agent-mm-accent)]">
                    Agent 1
                  </span>
                  <h4 className="text-sm font-bold text-[var(--text-primary)]">
                    Mastermind
                  </h4>
                </div>
              </div>
              <AgentPanelStatusBadge status={mastermind.status} />
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Decomposes requirements into smaller tasks, dependencies,
              priorities, and preparation deadlines.
            </p>

            <dl className="mt-3 space-y-1.5 border-t border-[var(--agent-mm-border)]/60 pt-3 text-xs">
              <div>
                <dt className="text-[11px] text-[var(--text-muted)]">
                  Input Received
                </dt>
                <dd className="mt-0.5 line-clamp-1 font-medium text-[var(--text-secondary)]">
                  {mastermind.inputSummary}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[var(--text-muted)]">Tasks Created</dt>
                <dd className="font-mono font-semibold text-[var(--text-primary)]">
                  {mastermind.tasksCreated > 0
                    ? `${mastermind.tasksCreated} tasks (${mastermind.stagesCount} stages)`
                    : "Pending"}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[var(--text-muted)]">Validation</dt>
                <dd className="font-mono font-semibold text-[var(--text-primary)]">
                  {mastermind.validationStatus}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Output Summary</dt>
                <dd className="mt-0.5 line-clamp-2 font-medium text-[var(--text-primary)]">
                  {mastermind.lastExecutionResult}
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-[var(--agent-mm-border)]/60 pt-2.5 text-[11px] font-semibold text-[var(--agent-mm-accent)]">
            <span>
              {mastermind.durationMs !== undefined
                ? `Duration: ${mastermind.durationMs}ms`
                : "Awaiting run"}
            </span>
            <span className="inline-flex items-center gap-1">
              Inspect Output
              {selectedAgent === "Mastermind" ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </span>
          </div>
        </button>

        {/* AGENT 2: WORKHORSE (Teal) */}
        <button
          type="button"
          onClick={() => toggleAgent("Workhorse")}
          className={`flex cursor-pointer flex-col justify-between rounded-xl border p-4 text-left transition ${
            selectedAgent === "Workhorse"
              ? "border-[#0D9488] bg-[var(--agent-wh-bg)] ring-1 ring-[#0D9488]"
              : "border-[var(--agent-wh-border)] bg-[var(--agent-wh-bg)] hover:border-[#14B8A6]"
          }`}
        >
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="rounded-lg bg-[#0F766E] p-2 text-white">
                  <Settings className="h-4 w-4" />
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--agent-wh-accent)]">
                    Agent 2
                  </span>
                  <h4 className="text-sm font-bold text-[var(--text-primary)]">
                    Workhorse
                  </h4>
                </div>
              </div>
              <AgentPanelStatusBadge status={workhorse.status} />
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Executes Mastermind tasks into a chronological schedule, INR
              budget, checklist, and resource plan.
            </p>

            <dl className="mt-3 space-y-1.5 border-t border-[var(--agent-wh-border)]/60 pt-3 text-xs">
              <div>
                <dt className="text-[11px] text-[var(--text-muted)]">
                  Input Received
                </dt>
                <dd className="mt-0.5 line-clamp-1 font-medium text-[var(--text-secondary)]">
                  {workhorse.inputSummary}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Schedule & Budget</dt>
                <dd className="mt-0.5 font-medium text-[var(--text-primary)]">
                  {workhorse.scheduleSummary}
                </dd>
                <dd className="text-[var(--text-secondary)]">
                  {workhorse.budgetStatus}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[var(--text-muted)]">Validation</dt>
                <dd className="font-mono font-semibold text-[var(--text-primary)]">
                  {workhorse.validationStatus}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Execution Result</dt>
                <dd className="mt-0.5 line-clamp-2 font-medium text-[var(--text-primary)]">
                  {workhorse.executionResult}
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-[var(--agent-wh-border)]/60 pt-2.5 text-[11px] font-semibold text-[var(--agent-wh-accent)]">
            <span>
              {workhorse.cyclesExecuted > 0
                ? `${workhorse.cyclesExecuted} execution pass(es)`
                : "Awaiting run"}
            </span>
            <span className="inline-flex items-center gap-1">
              Inspect Output
              {selectedAgent === "Workhorse" ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </span>
          </div>
        </button>

        {/* AGENT 3: DEVIL'S ADVOCATE (Amber) */}
        <button
          type="button"
          onClick={() => toggleAgent("Devil's Advocate")}
          className={`flex cursor-pointer flex-col justify-between rounded-xl border p-4 text-left transition ${
            selectedAgent === "Devil's Advocate"
              ? "border-[#D97706] bg-[var(--agent-da-bg)] ring-1 ring-[#D97706]"
              : "border-[var(--agent-da-border)] bg-[var(--agent-da-bg)] hover:border-[#F59E0B]"
          }`}
        >
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="rounded-lg bg-[#B45309] p-2 text-white">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--agent-da-accent)]">
                    Agent 3
                  </span>
                  <h4 className="text-sm font-bold text-[var(--text-primary)]">
                    Devil&apos;s Advocate
                  </h4>
                </div>
              </div>
              <AgentPanelStatusBadge status={devilsAdvocate.status} />
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Audits schedule overlaps, INR math, missing tasks, and safety
              risks; blocks flawed plans back to Workhorse.
            </p>

            <dl className="mt-3 space-y-1.5 border-t border-[var(--agent-da-border)]/60 pt-3 text-xs">
              <div>
                <dt className="text-[11px] text-[var(--text-muted)]">
                  Input Inspected
                </dt>
                <dd className="mt-0.5 line-clamp-1 font-medium text-[var(--text-secondary)]">
                  {devilsAdvocate.inputSummary}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[var(--text-muted)]">Issues Detected</dt>
                <dd className="font-mono font-semibold text-[var(--text-primary)]">
                  {devilsAdvocate.issuesDetectedCount} ({devilsAdvocate.criticalCount}{" "}
                  Critical / {devilsAdvocate.warningCount} Warning)
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">
                  Review Feedback Sent
                </dt>
                <dd className="mt-0.5 line-clamp-2 text-[var(--text-secondary)]">
                  {devilsAdvocate.correctionsRequested.length > 0
                    ? devilsAdvocate.correctionsRequested.slice(0, 2).join(" • ")
                    : "None required"}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">
                  Final Gate Result
                </dt>
                <dd className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {devilsAdvocate.finalApprovalStatus}
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-[var(--agent-da-border)]/60 pt-2.5 text-[11px] font-semibold text-[var(--agent-da-accent)]">
            <span>
              {devilsAdvocate.durationMs !== undefined
                ? `Duration: ${devilsAdvocate.durationMs}ms`
                : "Awaiting review"}
            </span>
            <span className="inline-flex items-center gap-1">
              Inspect Audit
              {selectedAgent === "Devil's Advocate" ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </span>
          </div>
        </button>
      </div>

      {/* Expandable Detailed Agent Inspector Drawer (Raw JSON Collapsed by Default) */}
      {selectedAgent && (
        <div className="mt-5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)] p-4 sm:p-5">
          <div className="flex items-center justify-between border-b border-[var(--border-default)] pb-3">
            <div>
              <h4 className="text-sm font-bold text-[var(--text-primary)]">
                {selectedAgent} — Detailed Execution, Handoffs & Validation
              </h4>
              <p className="text-xs text-[var(--text-muted)]">
                Preserves every cycle independently. Raw JSON stays collapsed by
                default.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedAgent(null)}
              className="cursor-pointer rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
              aria-label="Close agent details"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 space-y-3">
            {(selectedAgent === "Mastermind"
              ? mastermind.logs
              : selectedAgent === "Workhorse"
              ? workhorse.logs
              : devilsAdvocate.logs
            ).map((log) => {
              const showJson = Boolean(rawJsonVisible[log.id]);
              return (
                <div
                  key={log.id}
                  className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[var(--text-muted)]">
                        STEP {log.stepOrder}
                      </span>
                      {log.cycle > 0 && (
                        <span className="rounded bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                          Cycle {log.cycle}
                        </span>
                      )}
                      {log.validationStatus && (
                        <span className="rounded border border-[var(--border-default)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                          Validation: {log.validationStatus}
                        </span>
                      )}
                      {log.handoffTo && (
                        <span className="rounded border border-[var(--border-default)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
                          Handoff → {log.handoffTo}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[11px] text-[var(--text-muted)]">
                      {formatShortTime(log.timestamp)} • {log.durationMs}ms
                    </span>
                  </div>

                  <p className="mt-2 font-semibold text-[var(--text-primary)]">
                    {log.headline}
                  </p>
                  <p className="mt-1 text-[var(--text-secondary)]">
                    {log.summary}
                  </p>

                  {log.sectionsCorrected && log.sectionsCorrected.length > 0 && (
                    <p className="mt-1.5 text-[11px] text-[var(--agent-wh-accent)]">
                      <strong>Sections Corrected:</strong>{" "}
                      {log.sectionsCorrected.join(", ")}
                    </p>
                  )}

                  {log.reviewFeedback && log.reviewFeedback.length > 0 && (
                    <div className="mt-2 rounded border border-[var(--agent-da-border)] bg-[var(--agent-da-bg)] p-2.5 text-[11px] text-[var(--text-secondary)]">
                      <strong className="text-[var(--agent-da-accent)]">
                        Review Feedback:
                      </strong>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4">
                        {log.reviewFeedback.map((fb, idx) => (
                          <li key={idx}>{fb}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {log.highlights.length > 0 && (
                    <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[var(--text-secondary)]">
                      {log.highlights.map((h, i) => (
                        <li key={i}>{h}</li>
                      ))}
                    </ul>
                  )}

                  <div className="mt-2.5">
                    <button
                      type="button"
                      onClick={() => toggleRawJson(log.id)}
                      className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#2E47A3] hover:underline dark:text-[#93C5FD]"
                    >
                      <Code2 className="h-3.5 w-3.5" />
                      {showJson
                        ? "Hide Raw Input & Output JSON"
                        : "Show Raw Input & Output JSON"}
                    </button>

                    {showJson && (
                      <pre className="mt-2 max-h-60 overflow-auto rounded-md border border-[var(--border-default)] bg-[var(--bg-code)] p-3 font-mono text-[11px] text-[var(--text-code)]">
                        {JSON.stringify(
                          {
                            inputReceived: log.inputReceived ?? null,
                            output: log.rawOutput ?? log.rawPayload ?? null,
                          },
                          null,
                          2
                        )}
                      </pre>
                    )}
                  </div>
                </div>
              );
            })}

            {selectedAgent === "Mastermind" && plan && (
              <div className="rounded-lg border border-[var(--agent-mm-border)] bg-[var(--bg-surface)] p-3.5 text-xs">
                <p className="font-bold text-[var(--agent-mm-accent)]">
                  Generated Tasks ({plan.mastermind.tasks.length})
                </p>
                <ul className="mt-2 space-y-1 text-[var(--text-secondary)]">
                  {plan.mastermind.tasks.map((t) => (
                    <li key={t.id} className="flex justify-between gap-2">
                      <span>
                        <span className="font-mono text-[var(--text-muted)]">
                          {t.id}
                        </span>{" "}
                        {t.title} ({t.priority})
                      </span>
                      <span className="shrink-0 font-mono text-[var(--text-muted)]">
                        {t.suggestedDeadline}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
