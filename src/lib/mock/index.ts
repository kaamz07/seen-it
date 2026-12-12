import type {
  SearchEvent,
  SearchRequest,
  SearchResult,
  StepId,
  Understanding,
  Verdict,
  VideoMatch,
} from "@/lib/contract";
import sample from "./sample.json";

/**
 * Mock server for interface development. Only reachable when NEXT_PUBLIC_USE_MOCK=1
 * (see src/lib/client/api.ts, which imports this file dynamically so it stays out of
 * the default bundle). Videos, frames, handles, quotes, counts and scores come from
 * fixtures/raw/sample via build.mjs.
 *
 * Scenarios, picked with ?mock= in the URL:
 *   ok (default) | llm | insufficient | na | empty | error | stream-error | slow
 */
export type MockScenario = "ok" | "llm" | "insufficient" | "na" | "empty" | "error" | "stream-error" | "slow";

const pinned = sample.pinned as VideoMatch;
const matches = sample.matches as VideoMatch[];
const okVerdict = sample.verdict as Verdict;

function understanding(req: SearchRequest, scenario: MockScenario): Understanding {
  const hunt = scenario === "na";
  return {
    input: req.imageBase64 ? "image" : "text",
    name: hunt ? null : (req.nameOverride ?? "Stanley Quencher"),
    brand: hunt ? null : "Stanley",
    category: null,
    variants: hunt ? [] : ["Stanley Quencher", "Stanley cup"],
    visualDescription: req.text ?? "",
    isVideoHunt: hunt,
    keyPhrases: [],
  };
}

function build(req: SearchRequest, scenario: MockScenario): SearchResult {
  let verdict = okVerdict;
  let p: VideoMatch | null = pinned;
  let m = matches;
  if (scenario === "llm" && verdict.status === "ok") {
    verdict = { ...verdict, comments: { ...verdict.comments, source: "llm" } };
  } else if (scenario === "insufficient") {
    verdict = sample.insufficient.verdict as Verdict;
    m = sample.insufficient.matches as VideoMatch[];
  } else if (scenario === "na") {
    verdict = { status: "not_applicable" };
  } else if (scenario === "empty") {
    verdict = { status: "insufficient", totals: { videos: 0, views: 0 } };
    p = null;
    m = [];
  }
  return {
    id: `mock-${scenario}`,
    understanding: understanding(req, scenario),
    pinned: p,
    matches: m,
    verdict,
    meta: { source: "fixture", creditsConsumed: 0, tookMs: 0 },
  };
}

const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(t);
      reject(new DOMException("Aborted", "AbortError"));
    });
  });

export async function mockChip(id: string, scenario: MockScenario, signal?: AbortSignal): Promise<SearchResult> {
  await wait(scenario === "slow" ? 600_000 : 350, signal);
  if (scenario === "error" || scenario === "stream-error") throw new Error("Mock chip failure");
  const s = scenario === "ok" && id === "describe-it" ? "na" : scenario;
  return build({ text: id }, s);
}

export async function mockSearch(
  req: SearchRequest,
  scenario: MockScenario,
  onEvent: (e: SearchEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const result = build(req, scenario);
  const beat = scenario === "slow" ? 600_000 : 700;
  const step = async (id: StepId, ms = beat) => {
    onEvent({ type: "step", step: id, status: "start" });
    await wait(ms, signal);
    onEvent({ type: "step", step: id, status: "done" });
  };
  if (scenario === "error") {
    onEvent({ type: "step", step: "understand", status: "start" });
    await wait(500, signal);
    onEvent({ type: "error", code: "upstream", message: "Mock upstream failure" });
    return;
  }
  await step("understand", 700);
  onEvent({ type: "understanding", understanding: result.understanding });
  if (req.imageBase64 || scenario !== "na") await step("asset", 500);
  await step("search", 700);
  onEvent({ type: "results", pinned: result.pinned, matches: result.matches });
  if (scenario === "stream-error") {
    onEvent({ type: "step", step: "details", status: "start" });
    await wait(600, signal);
    onEvent({ type: "error", code: "upstream", message: "Mock upstream failure" });
    return;
  }
  await step("details");
  await step("verdict");
  onEvent({ type: "verdict", verdict: result.verdict });
  onEvent({ type: "done", result });
}
