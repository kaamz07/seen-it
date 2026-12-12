import "server-only";
import type { SearchEvent, SearchRequest, SearchResult, StepId, Understanding, VideoMatch } from "@/lib/contract";
import { findProduct } from "./product";
import { cacheGet, cacheSet, requestHash } from "./cache";
import { anthropicLlm, type Llm } from "./llm";
import { createAsset, creditsRunningTotal, OrianeError, searchContents } from "./oriane";
import type { OrianeContent } from "./oriane-types";
import { buildSearchQuery } from "./query";
import { dedupeCrossPosts, maxVisualScore, pickPinned, rankResults, toVideoMatch } from "./rank";
import { understandInput } from "./understand";
import { buildVerdict, sponsoredIdSet } from "./verdict";

/** Bumped when a saved result could hold something newer code would not return (v2: product page guard). */
const RESULTS_CACHE = "results-v2";

export const SEARCH_LIMIT = 24;
export const DETAIL_LIMIT = 6;
const MAX_IMAGE_BASE64_CHARS = 8_000_000;

export class BadInputError extends Error {}

export type Emit = (event: SearchEvent) => void;

export interface PipelineOptions {
  llm?: Llm;
  /** Skip the whole-result cache (the fixtures script wants meta from a real run). */
  noResultCache?: boolean;
}

/** Reads the real format from the file's first bytes; the declared type is often wrong. */
export function sniffImageType(base64: string): SearchRequest["imageMediaType"] | null {
  const head = Buffer.from(base64.slice(0, 24), "base64");
  if (head[0] === 0xff && head[1] === 0xd8) return "image/jpeg";
  if (head.subarray(0, 4).toString("latin1") === "\x89PNG") return "image/png";
  if (head.subarray(0, 4).toString("latin1") === "RIFF" && head.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

export function validateRequest(body: unknown): SearchRequest {
  const b = (body ?? {}) as Record<string, unknown>;
  const text = typeof b.text === "string" ? b.text.trim().slice(0, 500) : "";
  const imageBase64 = typeof b.imageBase64 === "string" ? b.imageBase64.replace(/^data:[^,]+,/, "") : "";
  const nameOverride = typeof b.nameOverride === "string" ? b.nameOverride.trim().slice(0, 120) : "";
  if (!text && !imageBase64 && !nameOverride) throw new BadInputError("Add a photo or tell us what you saw.");
  if (imageBase64.length > MAX_IMAGE_BASE64_CHARS) throw new BadInputError("That photo is too large. Try a smaller one.");
  const mediaType = imageBase64 ? sniffImageType(imageBase64) : null;
  if (imageBase64 && !mediaType) throw new BadInputError("Use a JPEG, PNG or WebP photo.");
  return {
    ...(text ? { text } : {}),
    ...(imageBase64 ? { imageBase64, imageMediaType: mediaType ?? undefined } : {}),
    ...(nameOverride ? { nameOverride } : {}),
  };
}

function resultCacheKey(req: SearchRequest) {
  return { ...req, imageBase64: req.imageBase64 ? requestHash(req.imageBase64) : undefined };
}

/** Runs one search and reports progress through `emit`, in contract order. Throws on failure. */
export async function runSearch(req: SearchRequest, emit: Emit, opts: PipelineOptions = {}): Promise<SearchResult> {
  const started = Date.now();
  const hash = requestHash(resultCacheKey(req));
  const step = (id: StepId, status: "start" | "done") => emit({ type: "step", step: id, status });

  if (!opts.noResultCache) {
    const hit = cacheGet<SearchResult>(RESULTS_CACHE, hash);
    if (hit) {
      const result: SearchResult = { ...hit, meta: { source: "cache", creditsConsumed: 0, tookMs: Date.now() - started } };
      emit({ type: "understanding", understanding: result.understanding });
      emit({ type: "results", pinned: result.pinned, matches: result.matches });
      emit({ type: "product", product: result.product ?? null });
      emit({ type: "verdict", verdict: result.verdict });
      emit({ type: "done", result });
      return result;
    }
  }

  const llm = opts.llm ?? anthropicLlm();
  let credits = 0;

  step("understand", "start");
  const understanding: Understanding = await understandInput(req, llm);
  emit({ type: "understanding", understanding });
  step("understand", "done");

  // Runs beside the video search, so it adds no waiting time. Never rejects.
  const productLookup = findProduct(understanding);

  step("asset", "start");
  const asset = await createAsset(
    req.imageBase64
      ? { type: "image", base64: req.imageBase64, mediaType: req.imageMediaType ?? "image/jpeg" }
      : { type: "text", text: understanding.visualDescription },
  );
  credits += asset.creditsConsumed;
  const assetId = asset.response.data.id;
  step("asset", "done");

  step("search", "start");
  const { query, sort } = buildSearchQuery(understanding, assetId);
  const search = await searchContents(query, { projection: "default", limit: SEARCH_LIMIT, sort });
  credits += search.creditsConsumed;
  const ranked = dedupeCrossPosts(rankResults(search.response.data.results, understanding));
  // For a named thing typed as text, keep only videos that really name it.
  // A photo keeps its visual matches too: the photo itself is the evidence.
  const kept =
    understanding.name && understanding.input === "text" && ranked.some((r) => r.about)
      ? ranked.filter((r) => r.about)
      : ranked;
  step("search", "done");

  step("details", "start");
  const top = kept.slice(0, DETAIL_LIMIT);
  const fullById = new Map<string, OrianeContent>();
  if (top.length > 0) {
    const ids = top.map((r) => r.content.id);
    const detail = await searchContents(buildSearchQuery(understanding, assetId, ids).query, {
      projection: "full",
      limit: DETAIL_LIMIT,
      sort,
    });
    credits += detail.creditsConsumed;
    for (const row of detail.response.data.results) fullById.set(row.id, row);
  }

  const cards = kept.map((r) => {
    const full = fullById.get(r.content.id);
    return {
      ...r,
      full,
      visualScore: full ? maxVisualScore(full) : null,
      match: toVideoMatch(r.content, understanding, { full, about: r.about }),
    };
  });
  const pinnedCard = pickPinned(cards.slice(0, DETAIL_LIMIT), understanding.input);
  const pinned: VideoMatch | null = pinnedCard?.match ?? null;
  const matches = cards.filter((c) => c !== pinnedCard).map((c) => c.match);
  emit({ type: "results", pinned, matches });
  step("details", "done");

  step("verdict", "start");
  const aboutCards = cards.filter((c) => c.about);
  const verdict = await buildVerdict({
    understanding,
    about: aboutCards.map((c) => c.content),
    aboutFull: aboutCards.flatMap((c) => (c.full ? [c.full] : [])),
    sponsoredIds: sponsoredIdSet(aboutCards.map((c) => c.match)),
    llm,
  });
  emit({ type: "verdict", verdict });
  step("verdict", "done");
  const product = await productLookup;
  emit({ type: "product", product });

  const result: SearchResult = {
    id: hash,
    understanding,
    pinned,
    matches,
    verdict,
    product,
    meta: { source: "live", creditsConsumed: credits, tookMs: Date.now() - started },
  };
  console.log(`[search] ${hash} credits=${credits} processTotal=${creditsRunningTotal()} tookMs=${result.meta.tookMs}`);
  cacheSet(RESULTS_CACHE, hash, resultCacheKey(req), result);
  emit({ type: "done", result });
  return result;
}

export function toErrorEvent(error: unknown): Extract<SearchEvent, { type: "error" }> {
  if (error instanceof BadInputError) return { type: "error", code: "bad_input", message: error.message };
  const status = (error as { status?: number } | null)?.status;
  if (status === 429) {
    return { type: "error", code: "rate_limited", message: "Too many searches right now. Try again in a minute." };
  }
  if (error instanceof OrianeError || typeof status === "number") {
    return { type: "error", code: "upstream", message: "The video search is not answering. Try again." };
  }
  return { type: "error", code: "internal", message: "Something went wrong on our side. Try again." };
}
