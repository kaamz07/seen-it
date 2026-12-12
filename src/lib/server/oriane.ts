import "server-only";
import { cacheGet, cacheSet, requestHash } from "./cache";
import type { OrianeAssetResponse, OrianeQuery, OrianeSearchResponse, Projection } from "./oriane-types";

const BASE = "https://connect.oriane.xyz/rest";

export class OrianeError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = "OrianeError";
  }
}

let runningTotal = 0;

/** Credits consumed by this process since it started (cache hits cost nothing). */
export function creditsRunningTotal(): number {
  return runningTotal;
}

export interface OrianeCall<T> {
  response: T;
  creditsConsumed: number;
  cached: boolean;
}

async function call<T extends { metadata?: { creditsConsumed?: number } }>(
  label: string,
  pathAndQuery: string,
  body: unknown,
  cacheBody: unknown = body,
): Promise<OrianeCall<T>> {
  const request = { path: pathAndQuery, body: cacheBody };
  const hash = requestHash(request);
  const hit = cacheGet<T>("oriane", hash);
  if (hit) {
    console.log(`[oriane] ${label} cache hit ${hash} credits=0 total=${runningTotal}`);
    return { response: hit, creditsConsumed: 0, cached: true };
  }
  const key = process.env.ORIANE_API_KEY;
  if (!key) throw new OrianeError(500, "NO_KEY", "ORIANE_API_KEY is not set");

  const res = await fetch(`${BASE}${pathAndQuery}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    // Non-JSON error body; handled below.
  }
  if (!res.ok || !json || (json as { error?: unknown }).error) {
    const err = (json as { error?: { code?: string; message?: string } } | null)?.error;
    throw new OrianeError(res.status, err?.code ?? "UNKNOWN", err?.message ?? `Oriane returned ${res.status}`);
  }
  const response = json as T;
  const creditsConsumed = response.metadata?.creditsConsumed ?? 0;
  runningTotal += creditsConsumed;
  console.log(`[oriane] ${label} ${hash} credits=${creditsConsumed} total=${runningTotal}`);
  cacheSet("oriane", hash, request, response);
  return { response, creditsConsumed, cached: false };
}

export type AssetInput =
  | { type: "text"; text: string }
  | { type: "image"; base64: string; mediaType: "image/jpeg" | "image/png" | "image/webp" };

export function createAsset(input: AssetInput): Promise<OrianeCall<OrianeAssetResponse>> {
  const body =
    input.type === "text"
      ? { type: "text", text: input.text }
      : { type: "image", image: { type: "base64", mediaType: input.mediaType, base64: input.base64 } };
  // Hash the image instead of storing megabytes of base64 in the cache key file.
  const cacheBody = input.type === "text" ? body : { type: "image", sha: requestHash(input.base64) };
  return call<OrianeAssetResponse>(`asset:${input.type}`, "/assets", body, cacheBody);
}

export interface SearchOptions {
  projection: Projection;
  limit: number;
  sort?: string;
  offset?: number;
  aiSearchAnchor?: string;
}

export function searchContents(query: OrianeQuery, opts: SearchOptions): Promise<OrianeCall<OrianeSearchResponse>> {
  const params = new URLSearchParams({ projection: opts.projection, limit: String(opts.limit) });
  if (opts.sort) params.set("sort", opts.sort);
  if (opts.offset) params.set("offset", String(opts.offset));
  if (opts.aiSearchAnchor) params.set("aiSearchAnchor", opts.aiSearchAnchor);
  return call<OrianeSearchResponse>(
    `search:${opts.projection}x${opts.limit}`,
    `/contents/search?${params.toString()}`,
    query,
  );
}
