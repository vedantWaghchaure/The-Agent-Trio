import { NextRequest, NextResponse } from "next/server";
import {
  deleteEventPlanFromDatabase,
  getEventPlanFromDatabase,
  isSupabaseConfigured,
  saveEventPlanToDatabase,
} from "@/lib/persistence";
import { EventPlanRecord } from "@/types/event-plan";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        found: false,
        source: "local-demo",
        error:
          "Supabase credentials are missing on the server (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).",
      },
      { status: 503 }
    );
  }

  const result = await getEventPlanFromDatabase(id);
  if (result.error) {
    return NextResponse.json(result, { status: 500 });
  }
  if (!result.found) {
    return NextResponse.json(result, { status: 404 });
  }
  return NextResponse.json(result);
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        saved: false,
        source: "local-demo",
        id,
        error:
          "Supabase credentials are not configured; cannot save permanently to PostgreSQL.",
      },
      { status: 503 }
    );
  }

  let body: EventPlanRecord;
  try {
    body = (await request.json()) as EventPlanRecord;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body || body.id !== id) {
    return NextResponse.json({ error: "Plan ID mismatch" }, { status: 400 });
  }

  const result = await saveEventPlanToDatabase(body);
  return NextResponse.json(result, { status: result.saved ? 200 : 500 });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        deleted: false,
        source: "local-demo",
        id,
        error: "Supabase credentials not configured.",
      },
      { status: 503 }
    );
  }

  const result = await deleteEventPlanFromDatabase(id);
  return NextResponse.json(
    { deleted: result.deleted, source: "supabase", id, error: result.error },
    { status: result.deleted ? 200 : 500 }
  );
}
