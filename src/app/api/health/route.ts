import { NextResponse } from "next/server";
import { isLiveAiConfigured } from "@/lib/agents/gemini-client";
import { testSupabaseConnection } from "@/lib/persistence";

export async function GET() {
  const dbHealth = await testSupabaseConnection();

  return NextResponse.json({
    ok: true,
    liveAiConfigured: isLiveAiConfigured(),
    supabaseConfigured: dbHealth.supabaseConfigured,
    persistenceSource: dbHealth.persistenceSource,
    dbHealth,
    model: isLiveAiConfigured()
      ? "gemini-4-hydrogen"
      : "deterministic-demo-engine",
    timestamp: new Date().toISOString(),
  });
}
