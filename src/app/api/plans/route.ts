import { NextResponse } from "next/server";
import { listEventPlansFromDatabase } from "@/lib/persistence";

export async function GET() {
  const result = await listEventPlansFromDatabase();
  const status =
    result.dbStatus === "error" || result.dbStatus === "schema_missing"
      ? 503
      : 200;
  return NextResponse.json(result, { status });
}
