import type { ErrorCode, SearchEvent, SearchRequest, SearchResult } from "@/lib/contract";
import type { MockScenario } from "@/lib/mock";

/**
 * Build-time flag, off by default. The mock module is only ever loaded through the
 * dynamic imports below, so with the flag off its chunk is never requested.
 */
export const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK === "1";

export class SearchError extends Error {
  code: ErrorCode | "network" | "not_found";
  constructor(code: SearchError["code"], message: string) {
    super(message);
    this.code = code;
  }
}

function scenario(): MockScenario {
  if (typeof window === "undefined") return "ok";
  return (new URLSearchParams(window.location.search).get("mock") as MockScenario | null) ?? "ok";
}

export async function fetchChip(id: string, signal?: AbortSignal): Promise<SearchResult> {
  if (process.env.NEXT_PUBLIC_USE_MOCK === "1") {
    const { mockChip } = await import("@/lib/mock");
    try {
      return await mockChip(id, scenario(), signal);
    } catch (e) {
      if (e instanceof DOMException) throw e;
      throw new SearchError("internal", "mock");
    }
  }
  let res: Response;
  try {
    res = await fetch(`/api/chips/${encodeURIComponent(id)}`, { signal });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new SearchError("network", "fetch failed");
  }
  if (res.status === 404) throw new SearchError("not_found", "chip not available");
  if (!res.ok) throw new SearchError("internal", `status ${res.status}`);
  return (await res.json()) as SearchResult;
}

/** Reads the NDJSON stream from POST /api/search and calls onEvent for each line. */
export async function streamSearch(
  req: SearchRequest,
  onEvent: (e: SearchEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  if (process.env.NEXT_PUBLIC_USE_MOCK === "1") {
    const { mockSearch } = await import("@/lib/mock");
    return mockSearch(req, scenario(), onEvent, signal);
  }
  let res: Response;
  try {
    res = await fetch("/api/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
      signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new SearchError("network", "fetch failed");
  }
  if (!res.body) throw new SearchError(res.status === 429 ? "rate_limited" : "internal", `status ${res.status}`);
  const isNdjson = (res.headers.get("content-type") ?? "").includes("ndjson");
  if (!res.ok && !isNdjson) {
    throw new SearchError(res.status === 429 ? "rate_limited" : res.status === 400 ? "bad_input" : "internal", `status ${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let sawTerminal = false;
  const emit = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let event: SearchEvent;
    try {
      event = JSON.parse(trimmed) as SearchEvent;
    } catch {
      return;
    }
    if (event.type === "done" || event.type === "error") sawTerminal = true;
    onEvent(event);
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      emit(buffer.slice(0, nl));
      buffer = buffer.slice(nl + 1);
    }
  }
  emit(buffer + decoder.decode());
  if (!sawTerminal) throw new SearchError("internal", "stream ended early");
}
