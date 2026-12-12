import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { cacheGet, cacheSet, requestHash } from "./cache";

export type LlmContent =
  | { type: "text"; text: string }
  | { type: "image"; mediaType: "image/jpeg" | "image/png" | "image/webp"; base64: string };

export interface LlmJsonRequest {
  /** "fast" for input understanding, "smart" for verdict writing. */
  tier: "fast" | "smart";
  system: string;
  content: LlmContent[];
  toolName: string;
  toolDescription: string;
  /** JSON schema of the object the model must return. */
  schema: Record<string, unknown>;
  maxTokens?: number;
}

/** The only LLM surface the pipeline uses, so tests can inject responses. */
export interface Llm {
  json<T>(request: LlmJsonRequest): Promise<T>;
}

const MODELS = {
  fast: process.env.ANTHROPIC_FAST_MODEL || "claude-haiku-5-5",
  smart: process.env.ANTHROPIC_SMART_MODEL || "claude-sonnet-5-5",
};

/** Structured outputs require every object to forbid extra properties. */
function strictSchema(schema: unknown): Record<string, unknown> {
  if (Array.isArray(schema)) return schema.map(strictSchema) as unknown as Record<string, unknown>;
  if (!schema || typeof schema !== "object") return schema as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(schema)) out[k] = strictSchema(v);
  if (out.type === "object") out.additionalProperties = false;
  return out;
}

export function hasAnthropicKey(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export function anthropicLlm(): Llm {
  let client: Anthropic | null = null;
  return {
    async json<T>(request: LlmJsonRequest): Promise<T> {
      const model = MODELS[request.tier];
      const cacheKey = {
        model,
        ...request,
        content: request.content.map((c) => (c.type === "image" ? { type: "image", sha: requestHash(c.base64) } : c)),
      };
      const hash = requestHash(cacheKey);
      const hit = cacheGet<T>("llm", hash);
      if (hit) return hit;

      client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
      const message = await client.messages.create({
        model,
        max_tokens: request.maxTokens ?? 2000,
        system: request.system,
        output_config: { format: { type: "json_schema", schema: strictSchema(request.schema) } },
        messages: [
          {
            role: "user",
            content: request.content.map((c) =>
              c.type === "text"
                ? { type: "text" as const, text: c.text }
                : {
                    type: "image" as const,
                    source: { type: "base64" as const, media_type: c.mediaType, data: c.base64 },
                  },
            ),
          },
        ],
      });
      const text = message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
      let value: T;
      try {
        value = JSON.parse(text) as T;
      } catch {
        throw new Error("The model returned no structured answer");
      }
      cacheSet("llm", hash, cacheKey, value);
      return value;
    },
  };
}
