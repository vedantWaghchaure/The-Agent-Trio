import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { testSingleAgentPrompt } from "@/lib/agents/orchestrator";
import { runtimeAgentPromptConfigSchema } from "@/lib/prompt-studio";
import { eventInputSchema } from "@/lib/schemas";
import { EventPlanRecord } from "@/types/event-plan";
import { RuntimeAgentPromptConfig } from "@/types/prompt-studio";

const testPromptRequestSchema = z.object({
  agent: z.enum(["Mastermind", "Workhorse", "Devil's Advocate"]),
  promptConfig: runtimeAgentPromptConfigSchema,
  input: eventInputSchema,
  existingPlan: z.unknown().optional(),
  preferDemoMode: z.boolean().optional(),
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

  const parsed = testPromptRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid prompt test payload.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const { agent, promptConfig, input, existingPlan, preferDemoMode } =
    parsed.data;

  if (promptConfig.agent !== agent) {
    return NextResponse.json(
      { error: "Agent identifier mismatch between request and promptConfig." },
      { status: 400 }
    );
  }

  const result = await testSingleAgentPrompt({
    agent,
    promptConfig: promptConfig as unknown as RuntimeAgentPromptConfig,
    input,
    existingPlan: existingPlan as EventPlanRecord | undefined,
    preferDemoMode,
  });

  return NextResponse.json({ result });
}
