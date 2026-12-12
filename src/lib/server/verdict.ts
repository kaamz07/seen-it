import type { Claim, Meter, SplitSide, Tone, Understanding, Verdict, VideoMatch } from "@/lib/contract";
import type { Llm } from "./llm";
import type { OrianeContent } from "./oriane-types";
import { collapseWhitespace } from "./text";
import { urlAtTimestamp } from "./urls";

export const MIN_VIDEOS_FOR_VERDICT = 5;

/** Oriane polarity is -1..1; meters are 0..100. */
export function polarityToScore(polarity: number): number {
  return Math.round(Math.min(100, Math.max(0, (polarity + 1) * 50)));
}

/** Confidence-weighted mean polarity. Null when nothing carries weight. */
export function weightedPolarity(samples: { polarity: number | null | undefined; confidence: number | null | undefined }[]): {
  polarity: number | null;
  sampleSize: number;
} {
  let sum = 0;
  let weight = 0;
  let sampleSize = 0;
  for (const s of samples) {
    if (typeof s.polarity !== "number" || typeof s.confidence !== "number" || s.confidence <= 0) continue;
    sum += s.polarity * s.confidence;
    weight += s.confidence;
    sampleSize += 1;
  }
  return { polarity: weight > 0 ? sum / weight : null, sampleSize };
}

function transcriptSamples(videos: OrianeContent[]) {
  return videos.flatMap((v) =>
    v.media.map((m) => ({ polarity: m.transcriptSentimentPolarity, confidence: m.transcriptSentimentPolarityConfidence })),
  );
}

export function creatorsMeter(videos: OrianeContent[]): Meter {
  const perVideo = videos.map((v) => weightedPolarity(transcriptSamples([v])));
  const { polarity } = weightedPolarity(transcriptSamples(videos));
  return {
    score: polarity === null ? null : polarityToScore(polarity),
    source: "oriane",
    sampleSize: perVideo.filter((p) => p.polarity !== null).length,
  };
}

export function commentsMeter(videos: OrianeContent[]): Meter {
  const { polarity, sampleSize } = weightedPolarity(
    videos.map((v) => ({
      polarity: v.commentsGlobalSentimentPolarity,
      confidence: v.commentsGlobalSentimentPolarityConfidence,
    })),
  );
  return { score: polarity === null ? null : polarityToScore(polarity), source: "oriane", sampleSize };
}

export function toneFor(creators: number | null, comments: number | null): Tone {
  const scores = [creators, comments].filter((s): s is number => s !== null);
  if (scores.length === 0) return "mixed";
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
  const gap = scores.length === 2 ? Math.abs(scores[0] - scores[1]) : 0;
  if (gap >= 30) return "mixed";
  if (mean >= 65) return "good";
  if (mean < 40) return "bad";
  return "mixed";
}

function sumViews(videos: OrianeContent[]): number {
  return videos.reduce((total, v) => total + (v.viewsCount ?? 0), 0);
}

export function splitSide(videos: OrianeContent[]): SplitSide {
  return { videos: videos.length, views: sumViews(videos), creatorsScore: creatorsMeter(videos).score };
}

export function totalsOf(videos: OrianeContent[]): { videos: number; views: number } {
  return { videos: videos.length, views: sumViews(videos) };
}

// ---------- Quotes ----------

export interface Evidence {
  /** Short reference the model cites, e.g. "v2". */
  ref: string;
  video: OrianeContent;
  chunks: { startSeconds: number; text: string }[];
  comments: string[];
}

export function buildEvidence(fullRows: OrianeContent[]): Evidence[] {
  return fullRows.map((video, i) => ({
    ref: `v${i + 1}`,
    video,
    chunks: video.media
      .flatMap((m) => m.transcriptChunks ?? [])
      .filter((c) => c.text?.trim())
      .map((c) => ({ startSeconds: c.startSeconds, text: c.text })),
    comments: (video.popularComments ?? []).map((c) => c.content).filter((c) => c?.trim()),
  }));
}

/**
 * Finds a quote verbatim (whitespace collapsed, nothing else forgiven) in a
 * video's transcript chunks, which may be split mid-sentence. Returns the start
 * time of the chunk where the quote begins, or null when it is not there.
 */
export function locateTranscriptQuote(quote: string, chunks: { startSeconds: number; text: string }[]): number | null {
  const q = collapseWhitespace(quote);
  if (q.length < 8) return null;
  let joined = "";
  const starts: { offset: number; startSeconds: number }[] = [];
  for (const chunk of chunks) {
    const text = collapseWhitespace(chunk.text);
    if (!text) continue;
    if (joined) joined += " ";
    starts.push({ offset: joined.length, startSeconds: chunk.startSeconds });
    joined += text;
  }
  const at = joined.indexOf(q);
  if (at < 0) return null;
  let startSeconds = starts[0]?.startSeconds ?? 0;
  for (const s of starts) {
    if (s.offset <= at) startSeconds = s.startSeconds;
    else break;
  }
  return startSeconds;
}

export function commentHasQuote(quote: string, comments: string[]): boolean {
  const q = collapseWhitespace(quote);
  return q.length >= 8 && comments.some((c) => collapseWhitespace(c).includes(q));
}

export interface RawClaim {
  text?: string;
  quote?: string;
  source?: string;
  video?: string;
}

/** Turns a model claim into a contract Claim, or null when its quote is not verbatim in the cited source. */
export function verifyClaim(raw: RawClaim, evidence: Evidence[]): Claim | null {
  const text = raw.text?.trim();
  const quote = raw.quote ? collapseWhitespace(raw.quote) : "";
  const ev = evidence.find((e) => e.ref === raw.video);
  if (!text || !quote || !ev) return null;
  const ref = {
    platform: ev.video.platform,
    platformId: ev.video.platformId,
    profileHandle: ev.video.profileHandle,
    platformType: ev.video.platformType,
  };
  const base = { text, quote, videoId: ev.video.id, profileHandle: ev.video.profileHandle, platform: ev.video.platform };
  if (raw.source === "transcript") {
    const startSeconds = locateTranscriptQuote(quote, ev.chunks);
    if (startSeconds === null) return null;
    return { ...base, source: "transcript", timestampSeconds: startSeconds, url: urlAtTimestamp(ref, startSeconds) };
  }
  if (raw.source === "comment") {
    if (!commentHasQuote(quote, ev.comments)) return null;
    return { ...base, source: "comment", timestampSeconds: null, url: urlAtTimestamp(ref, null) };
  }
  return null;
}

export function verifyClaims(raws: RawClaim[] | undefined, evidence: Evidence[], max = 3): Claim[] {
  const out: Claim[] = [];
  const seen = new Set<string>();
  for (const raw of raws ?? []) {
    const claim = verifyClaim(raw, evidence);
    if (!claim || seen.has(claim.quote)) continue;
    seen.add(claim.quote);
    out.push(claim);
    if (out.length === max) break;
  }
  return out;
}

// ---------- LLM steps ----------

function evidenceText(evidence: Evidence[]): string {
  return evidence
    .map((e) => {
      const chunks = e.chunks.map((c) => `[${Math.floor(c.startSeconds)}s] ${collapseWhitespace(c.text)}`).join("\n");
      const comments = e.comments.map((c) => `- ${collapseWhitespace(c)}`).join("\n");
      return `### ${e.ref} (@${e.video.profileHandle}, ${e.video.platform})\nTRANSCRIPT:\n${chunks || "(none)"}\nCOMMENTS:\n${comments || "(none)"}`;
    })
    .join("\n\n");
}

const CLAIM_ITEM = {
  type: "object",
  properties: {
    text: { type: "string", description: "The pro or con in at most 8 words, saying only what the quote says." },
    quote: { type: "string", description: "Exact consecutive words copied from that video's transcript or one of its comments. No edits, no ellipsis." },
    source: { type: "string", enum: ["transcript", "comment"] },
    video: { type: "string", description: "The video reference, e.g. v2." },
  },
  required: ["text", "quote", "source", "video"],
};

const VERDICT_SCHEMA = {
  type: "object",
  properties: {
    line: {
      type: "string",
      description: "One plain sentence, at most 18 words, answering 'is it worth it?' using only what these transcripts and comments say. No numbers that are not in the material.",
    },
    pros: { type: "array", items: CLAIM_ITEM, description: "Up to 5 candidate pros, best first." },
    cons: { type: "array", items: CLAIM_ITEM, description: "Up to 5 candidate cons, best first." },
  },
  required: ["line", "pros", "cons"],
};

interface RawVerdict {
  line?: string;
  pros?: RawClaim[];
  cons?: RawClaim[];
}

const VERDICT_SYSTEM =
  "You write an honest buyer's verdict from social video transcripts and comments. Use ONLY the supplied material: no outside knowledge, no invented facts or numbers. Every pro and con must be about the named thing itself and backed by a quote copied character for character from the cited video's transcript or comments. Prefer quotes that say something concrete about the thing. If the material holds fewer real pros or cons, return fewer.";

export async function writeVerdictText(
  llm: Llm,
  u: Understanding,
  evidence: Evidence[],
  scores: { creators: number | null; comments: number | null },
): Promise<{ line: string | null; pros: Claim[]; cons: Claim[] }> {
  const raw = await llm.json<RawVerdict>({
    tier: "smart",
    system: VERDICT_SYSTEM,
    content: [
      {
        type: "text",
        text: `Thing: ${u.name}${u.brand ? ` (brand: ${u.brand})` : ""}\nMeasured sentiment, 0-100: creators ${scores.creators ?? "unknown"}, comments ${scores.comments ?? "unknown"}. The verdict line must agree with it.\n\n${evidenceText(evidence)}`,
      },
    ],
    toolName: "write_verdict",
    toolDescription: "Record the verdict line and quoted pros and cons.",
    schema: VERDICT_SCHEMA,
    maxTokens: 2000,
  });
  return {
    line: raw.line?.trim() || null,
    pros: verifyClaims(raw.pros, evidence),
    cons: verifyClaims(raw.cons, evidence),
  };
}

const SENTIMENT_SCHEMA = {
  type: "object",
  properties: {
    videos: {
      type: "array",
      items: {
        type: "object",
        properties: {
          video: { type: "string" },
          creator: { type: ["number", "null"], description: "-1 (hates it) to 1 (loves it) from the transcript; null if no transcript or no opinion." },
          comments: { type: ["number", "null"], description: "-1 to 1 from the comments; null if none." },
        },
        required: ["video", "creator", "comments"],
      },
    },
  },
  required: ["videos"],
};

/** Fallback when Oriane's sentiment fields are null: the LLM scores the same transcripts and comments. */
export async function llmSentiment(
  llm: Llm,
  u: Understanding,
  evidence: Evidence[],
): Promise<{ creators: Meter; comments: Meter }> {
  const raw = await llm.json<{ videos?: { video: string; creator: number | null; comments: number | null }[] }>({
    tier: "smart",
    system: "Score sentiment toward the named thing using only the supplied transcripts and comments.",
    content: [{ type: "text", text: `Thing: ${u.name}\n\n${evidenceText(evidence)}` }],
    toolName: "score_sentiment",
    toolDescription: "Record a sentiment score per video.",
    schema: SENTIMENT_SCHEMA,
    maxTokens: 800,
  });
  const known = (raw.videos ?? []).filter((v) => evidence.some((e) => e.ref === v.video));
  const meter = (values: (number | null)[]): Meter => {
    const nums = values.filter((v): v is number => typeof v === "number" && v >= -1 && v <= 1);
    return {
      score: nums.length ? polarityToScore(nums.reduce((a, b) => a + b, 0) / nums.length) : null,
      source: "llm",
      sampleSize: nums.length,
    };
  };
  return { creators: meter(known.map((v) => v.creator)), comments: meter(known.map((v) => v.comments)) };
}

/** Factual line used only when the model returns none: states the measured scores, nothing else. */
export function fallbackLine(name: string, creators: Meter, comments: Meter): string {
  const parts: string[] = [];
  if (creators.score !== null) parts.push(`creators score it ${creators.score} out of 100`);
  if (comments.score !== null) parts.push(`comments ${comments.score} out of 100`);
  return parts.length ? `${name}: ${parts.join(", ")}.` : `${name}: not enough opinion in these videos to call it.`;
}

export interface VerdictInput {
  understanding: Understanding;
  /** Default-projection rows that are about the thing. */
  about: OrianeContent[];
  /** Full-projection rows (top results) that are about the thing. */
  aboutFull: OrianeContent[];
  /** Sponsored flag per content id, from the same detection the cards use. */
  sponsoredIds: Set<string>;
  llm: Llm;
}

export async function buildVerdict(input: VerdictInput): Promise<Verdict> {
  const { understanding: u, about, aboutFull, llm } = input;
  if (!u.name || u.isVideoHunt) return { status: "not_applicable" };
  const totals = totalsOf(about);
  if (about.length < MIN_VIDEOS_FOR_VERDICT) return { status: "insufficient", totals };

  const evidence = buildEvidence(aboutFull);
  let creators = creatorsMeter(about);
  let comments = commentsMeter(about);
  if ((creators.score === null || comments.score === null) && evidence.length > 0) {
    const scored = await llmSentiment(llm, u, evidence);
    if (creators.score === null) creators = scored.creators;
    if (comments.score === null) comments = scored.comments;
  }

  const organic = about.filter((v) => !input.sponsoredIds.has(v.id));
  const sponsored = about.filter((v) => input.sponsoredIds.has(v.id));
  const written = evidence.length
    ? await writeVerdictText(llm, u, evidence, { creators: creators.score, comments: comments.score })
    : { line: null, pros: [], cons: [] };

  return {
    status: "ok",
    line: written.line ?? fallbackLine(u.name, creators, comments),
    tone: toneFor(creators.score, comments.score),
    creators,
    comments,
    split: { organic: splitSide(organic), sponsored: splitSide(sponsored) },
    pros: written.pros,
    cons: written.cons,
    totals,
  };
}

export function sponsoredIdSet(matches: VideoMatch[]): Set<string> {
  return new Set(matches.filter((m) => m.sponsored).map((m) => m.id));
}
