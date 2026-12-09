import { Suspense } from "react";
import { connection } from "next/server";
import { isLiveAiConfigured } from "@/lib/agents/gemini-client";
import {
  listEventPlansFromDatabase,
  testSupabaseConnection,
} from "@/lib/persistence";
import { AgentTrioWorkspace } from "@/components/AgentTrioWorkspace";

async function DynamicWorkspaceLoader() {
  await connection();
  const liveAiAvailable = isLiveAiConfigured();
  const dbHealth = await testSupabaseConnection();
  const initialData =
    dbHealth.status === "connected"
      ? await listEventPlansFromDatabase()
      : {
          source: "local-demo" as const,
          dbStatus: dbHealth.status,
          plans: [],
          error:
            dbHealth.status === "schema_missing" || dbHealth.status === "error"
              ? dbHealth.message
              : undefined,
        };

  return (
    <AgentTrioWorkspace
      initialLiveAiAvailable={liveAiAvailable}
      initialPersistenceSource={dbHealth.persistenceSource}
      initialDbHealth={dbHealth}
      initialRemotePlans={initialData.plans}
      initialRemoteLoadError={initialData.error}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] text-sm text-[var(--text-muted)]">
          Loading The Agent Trio workspace...
        </div>
      }
    >
      <DynamicWorkspaceLoader />
    </Suspense>
  );
}
