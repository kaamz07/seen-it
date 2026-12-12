import "server-only";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/** Stable JSON: object keys sorted, so equal requests hash equally. */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

export function requestHash(request: unknown): string {
  return createHash("sha256").update(stableStringify(request)).digest("hex").slice(0, 32);
}

const memory = new Map<string, unknown>();

function cacheDir(): string {
  return process.env.SEEN_IT_CACHE_DIR || path.join(tmpdir(), "seen-it-cache");
}

function filePath(namespace: string, hash: string): string {
  return path.join(cacheDir(), namespace, `${hash}.json`);
}

export function cacheGet<T>(namespace: string, hash: string): T | undefined {
  const key = `${namespace}/${hash}`;
  if (memory.has(key)) return memory.get(key) as T;
  try {
    const stored = JSON.parse(readFileSync(filePath(namespace, hash), "utf8")) as { response: T };
    memory.set(key, stored.response);
    return stored.response;
  } catch {
    return undefined;
  }
}

/** Writes memory first, then disk. Disk failures (read-only hosts) are ignored. */
export function cacheSet(namespace: string, hash: string, request: unknown, response: unknown): void {
  memory.set(`${namespace}/${hash}`, response);
  try {
    const file = filePath(namespace, hash);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify({ request, response }));
  } catch {
    // Memory cache still holds the response.
  }
}
