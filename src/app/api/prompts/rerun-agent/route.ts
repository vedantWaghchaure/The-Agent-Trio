import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { rerunSingleAgentOnPlan } from "@/lib/agents/orchestrator";
import {
  saveEventPlanToDatabase,
  testSupabaseConnection,
} from "@/lib/persistence";
import { runtimeAgentPromptConfigSchema } from "@/lib/prompt-studio";
import { eventInputSchema } from "@/lib/schemas";
import { EventPlanRecord } from "@/types/event-plan";
import { RuntimeAgentPromptConfig } from "@/types/prompt-studio";

const rerunAgentRequestSchema = z.object({
  agent: z.enum(["Mastermind", "Workhorse", "Devil's Advocate"]),
  promptConfig: runtimeAgentPromptConfigSchema,
  currentPlan: z.object({
    id: z.string().min(1),
    input: eventInputSchema,
  }).passthrough(),
  preferDemoMode: z.boolean().optional(),
  persistImmediately: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = rerunAgentRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid agent rerun payload.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const { agent, promptConfig, currentPlan, preferDemoMode, persistImmediately } =
    parsed.data;

  if (promptConfig.agent !== agent) {
    return NextResponse.json(
      { error: "Agent identifier mismatch between request and promptConfig." },
      { status: 400 }
    );
  }

  const updatedPlan = await rerunSingleAgentOnPlan({
    currentPlan: currentPlan as unknown as EventPlanRecord,
    agent,
    promptConfig: promptConfig as unknown as RuntimeAgentPromptConfig,
    preferDemoMode,
  });

  if (persistImmediately) {
    const dbHealth = await testSupabaseConnection();
    if (dbHealth.status === "connected") {
      const saveResult = await saveEventPlanToDatabase(updatedPlan);
      if (!saveResult.saved && saveResult.error) {
        updatedPlan.persistenceSource = "local-demo";
        updatedPlan.executionNotes = [
          ...updatedPlan.executionNotes,
          `Database update failed (${saveResult.error}); returned plan kept locally.`,
        ];
      }
    }
  }

  return NextResponse.json({ plan: updatedPlan });
}
