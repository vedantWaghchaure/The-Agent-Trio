import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { runAgentTrioOrchestration } from "@/lib/agents/orchestrator";
import {
  saveEventPlanToDatabase,
  testSupabaseConnection,
} from "@/lib/persistence";
import { eventInputSchema } from "@/lib/schemas";
import { runtimePromptBundleSchema } from "@/lib/prompt-studio";
import { OrchestrationProgressEvent } from "@/types/event-plan";
import { RuntimePromptBundle } from "@/types/prompt-studio";

const generateRequestSchema = z.object({
  input: eventInputSchema,
  preferDemoMode: z.boolean().optional(),
  promptConfigs: runtimePromptBundleSchema.optional(),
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

  const parsed = generateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validation failed. Check event details and try again.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const { input, preferDemoMode, promptConfigs } = parsed.data;
  const dbHealth = await testSupabaseConnection();
  const persistenceSource = dbHealth.persistenceSource;

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: OrchestrationProgressEvent) => {
        const line = `data: ${JSON.stringify(payload)}\n\n`;
        controller.enqueue(encoder.encode(line));
      };

      try {
        const plan = await runAgentTrioOrchestration({
          input,
          preferDemoMode,
          persistenceSource,
          promptConfigs: promptConfigs as RuntimePromptBundle | undefined,
          onProgress: (event) => {
            send(event);
          },
        });

        if (persistenceSource === "supabase") {
          const saveResult = await saveEventPlanToDatabase(plan);
          if (!saveResult.saved) {
            plan.persistenceSource = "local-demo";
            plan.executionNotes = [
              ...plan.executionNotes,
              `Remote PostgreSQL save failed (${saveResult.error ?? "unknown error"}); held in browser demo session.`,
            ];
          }
        } else if (
          dbHealth.status === "schema_missing" ||
          dbHealth.status === "error"
        ) {
          plan.executionNotes = [
            ...plan.executionNotes,
            `Database persistence inactive (${dbHealth.message}); held in Local Browser Session (Demo Persistence).`,
          ];
        }

        send({
          type: "complete",
          status: plan.orchestrationStatus,
          plan,
        });
      } catch (err) {
        send({
          type: "error",
          status: "Failed",
          error:
            err instanceof Error
              ? err.message
              : "Unexpected orchestration error occurred.",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
