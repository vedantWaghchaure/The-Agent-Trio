import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

export class AgentAIError extends Error {
  constructor(
    public readonly code:
      | "missing_credentials"
      | "timeout"
      | "rate_limit"
      | "invalid_response"
      | "network_error",
    message: string
  ) {
    super(message);
    this.name = "AgentAIError";
  }
}

export function getServerGeminiApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  return key && key.trim().length > 0 ? key.trim() : null;
}

export function isLiveAiConfigured(): boolean {
  return getServerGeminiApiKey() !== null;
}

function extractJsonString(rawText: string): string {
  const trimmed = rawText.trim();
  const fenceMatch = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  if (fenceMatch) {
    return fenceMatch[1].trim();
  }
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new AgentAIError(
              "timeout",
              `${label} timed out after ${Math.round(timeoutMs / 1000)}s`
            )
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function callStructuredGeminiAgent<T>(options: {
  agentName: string;
  systemInstruction: string;
  prompt: string;
  schema: z.ZodType<T>;
  timeoutMs?: number;
}): Promise<T> {
  const apiKey = getServerGeminiApiKey();
  if (!apiKey) {
    throw new AgentAIError(
      "missing_credentials",
      "No GEMINI_API_KEY or GOOGLE_API_KEY configured on the server."
    );
  }

  const ai = new GoogleGenAI({ apiKey });
  const timeoutMs = options.timeoutMs ?? 28_000;
  const maxAttempts = 2;

  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const interaction = await withTimeout(
        ai.interactions.create({
          model: "gemini-4-hydrogen",
          system_instruction: options.systemInstruction,
          input: options.prompt,
          response_format: {
            type: "text",
            mime_type: "application/json",
          },
          store: false,
        }),
        timeoutMs,
        options.agentName
      );

      const rawText = interaction.output_text;
      if (!rawText || typeof rawText !== "string") {
        throw new AgentAIError(
          "invalid_response",
          `${options.agentName} returned an empty response.`
        );
      }

      const jsonText = extractJsonString(rawText);
      const parsedJson = JSON.parse(jsonText);
      const validated = options.schema.safeParse(parsedJson);

      if (!validated.success) {
        const issueSummary = validated.error.issues
          .slice(0, 3)
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; ");
        throw new AgentAIError(
          "invalid_response",
          `${options.agentName} JSON failed schema validation (${issueSummary})`
        );
      }

      return validated.data;
    } catch (err) {
      lastError = err;
      const message = err instanceof Error ? err.message : String(err);

      if (err instanceof AgentAIError && err.code === "missing_credentials") {
        throw err;
      }

      const isRateLimit =
        message.includes("429") ||
        message.toLowerCase().includes("rate") ||
        message.toLowerCase().includes("quota");

      if (isRateLimit && attempt === maxAttempts) {
        throw new AgentAIError(
          "rate_limit",
          `${options.agentName} hit API rate limits: ${message}`
        );
      }

      if (attempt < maxAttempts) {
        await new Promise((res) => setTimeout(res, 900 * attempt));
        continue;
      }
    }
  }

  if (lastError instanceof AgentAIError) {
    throw lastError;
  }

  throw new AgentAIError(
    "network_error",
    `${options.agentName} request failed: ${
      lastError instanceof Error ? lastError.message : "Unknown error"
    }`
  );
}
