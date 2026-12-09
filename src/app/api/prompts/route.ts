import { NextRequest, NextResponse } from "next/server";
import {
  getActivePersistenceSource,
  listPromptVersionsFromDatabase,
  savePromptVersionToDatabase,
} from "@/lib/persistence";
import { promptValidationSchema } from "@/lib/prompt-studio";
import { AgentSimpleConfig, PromptVersionRecord } from "@/types/prompt-studio";
import { z } from "zod";

const savePromptRequestSchema = promptValidationSchema.extend({
  promptId: z.string().min(1).optional(),
  versionNumber: z.number().int().min(1),
  userId: z.string().optional(),
});

export async function GET(request: NextRequest) {
  const eventId = request.nextUrl.searchParams.get("eventId")?.trim();
  if (!eventId) {
    return NextResponse.json(
      { error: "Missing required eventId query parameter." },
      { status: 400 }
    );
  }

  const result = await listPromptVersionsFromDatabase(eventId);
  return NextResponse.json(result);
}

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

  const parsed = savePromptRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Prompt validation failed.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const now = new Date().toISOString();
  const record: PromptVersionRecord = {
    promptId:
      data.promptId ??
      `prm-${data.agent.toLowerCase().replace(/[^a-z]+/g, "")}-${Date.now()}`,
    agent: data.agent,
    eventId: data.eventId,
    userId: data.userId,
    versionNumber: data.versionNumber,
    promptContent: data.promptContent,
    customInstructions: data.customInstructions,
    simpleConfig: data.simpleConfig as unknown as AgentSimpleConfig,
    templateId: data.templateId,
    createdAt: now,
    updatedAt: now,
    author: data.author ?? "Event Organizer",
    changeNote: data.changeNote ?? `Saved version ${data.versionNumber}`,
    isActive: true,
  };

  const persistenceSource = getActivePersistenceSource();
  if (persistenceSource === "supabase") {
    const saved = await savePromptVersionToDatabase(record);
    if (!saved.saved) {
      return NextResponse.json(
        {
          saved: false,
          source: "supabase",
          version: record,
          error: saved.error ?? "Failed to persist prompt version in database.",
        },
        { status: 500 }
      );
    }
    return NextResponse.json({
      saved: true,
      source: "supabase",
      version: record,
    });
  }

  return NextResponse.json({
    saved: true,
    source: "local-demo",
    version: record,
  });
}
