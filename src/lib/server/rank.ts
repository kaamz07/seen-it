import type { Frame, MatchKind, MatchLine, Understanding, VideoMatch } from "@/lib/contract";
import type { OrianeContent } from "./oriane-types";
import { detectSponsored } from "./sponsored";
import { collapseWhitespace, containsPhrase, normalize, squash } from "./text";
import { embedUrl, postUrl } from "./urls";

export function transcriptOf(c: OrianeContent): string {
  return c.media.map((m) => m.transcript ?? "").filter(Boolean).join(" ");
}

export function onScreenTextOf(c: OrianeContent): string[] {
  return c.media.flatMap((m) => m.onScreenText ?? []);
}

function hashtagHit(c: OrianeContent, variants: string[]): boolean {
  const tags = c.hashtags.map(squash);
  return variants.some((v) => tags.includes(squash(v)));
}

function timesSaid(c: OrianeContent, variants: string[]): number {
  const transcript = ` ${normalize(transcriptOf(c))} `;
  let said = 0;
  for (const v of variants) {
    const needle = ` ${normalize(v)} `;
    if (needle.trim()) said += transcript.split(needle).length - 1;
  }
  return said;
}

/**
 * A video is "about" the named thing when one of its searched spellings is in
 * the title, caption, hashtags or on-screen text, or is said at least twice.
 * A single passing mention in a vlog does not count. Checked in code; the
 * search match alone is not trusted.
 */
export function isAbout(c: OrianeContent, variants: string[]): boolean {
  if (variants.length === 0) return false;
  const written = [c.title ?? "", c.caption ?? "", onScreenTextOf(c).join(" ")];
  if (variants.some((v) => written.some((f) => containsPhrase(f, v))) || hashtagHit(c, variants)) return true;
  // Longer spellings contain shorter ones ("Stanley Quencher tumbler"); count the most frequent single spelling.
  return Math.max(...variants.map((v) => timesSaid(c, [v]))) >= 2;
}

/** Same creator posting the same caption on two platforms: keep the first (best ranked). */
export function dedupeCrossPosts<T extends { content: OrianeContent }>(rows: T[]): T[] {
  const seen = new Set<string>();
  return rows.filter((r) => {
    const caption = normalize(r.content.caption ?? r.content.title ?? "").slice(0, 80);
    if (!caption) return true;
    const key = `${squash(r.content.profileDisplayName ?? r.content.profileHandle)}|${caption}`;
    const handleKey = `${squash(r.content.profileHandle)}|${caption}`;
    if (seen.has(key) || seen.has(handleKey)) return false;
    seen.add(key);
    seen.add(handleKey);
    return true;
  });
}

export const MAX_FRAMES = 8;

/** Evenly samples a long frame list, always keeping the best visual match. */
export function sampleFrames(frames: Frame[], max = MAX_FRAMES): Frame[] {
  if (frames.length <= max) return frames;
  const picked = new Set<number>();
  for (let i = 0; i < max; i++) picked.add(Math.round((i * (frames.length - 1)) / (max - 1)));
  let best = -1;
  frames.forEach((f, i) => {
    if (f.visualScore !== null && (best < 0 || f.visualScore > (frames[best].visualScore ?? -1))) best = i;
  });
  if (best >= 0 && !picked.has(best)) {
    // Swap the nearest sampled frame for the best one.
    const nearest = [...picked].reduce((a, b) => (Math.abs(b - best) < Math.abs(a - best) ? b : a));
    picked.delete(nearest);
    picked.add(best);
  }
  return [...picked].sort((a, b) => a - b).map((i) => frames[i]);
}

/** How strongly the text of a video points at the searched terms. Pure. */
export function relevanceScore(c: OrianeContent, terms: string[]): number {
  if (terms.length === 0) return 0;
  let score = 0;
  const inTitle = terms.some((t) => containsPhrase(c.title ?? "", t));
  const inCaption = terms.some((t) => containsPhrase(c.caption ?? "", t)) || hashtagHit(c, terms);
  const said = timesSaid(c, terms);
  const onScreen = terms.some((t) => containsPhrase(onScreenTextOf(c).join(" "), t));
  if (inTitle) score += 3;
  if (inCaption) score += 3;
  if (said > 0) score += 2 + Math.min(said - 1, 3) * 0.5;
  if (onScreen) score += 1;
  return score;
}

/** Share of the distinctive words of a described scene that the video's own text contains. Pure. */
export function wordOverlap(c: OrianeContent, phrases: string[]): number {
  const words = [...new Set(phrases.join(" ").toLowerCase().match(/[a-z]{4,}/g) ?? [])];
  if (words.length === 0) return 0;
  const text = ` ${[c.title ?? "", c.caption ?? "", transcriptOf(c)].join(" ").toLowerCase()} `;
  const hits = words.filter((w) => new RegExp(`\\b${w}`).test(text)).length;
  return hits / words.length;
}

/** Larger than any score a video can reach without naming the thing. */
export const NAMED_PHOTO_BOOST = 20;

export interface Ranked {
  content: OrianeContent;
  about: boolean;
  score: number;
}

/**
 * Order the default-projection rows. Oriane's own order (visual similarity for a
 * photo, transcript relevance then visual similarity for text) is combined with
 * how clearly the video's text names the thing. Ties keep Oriane's order.
 */
export function rankResults(results: OrianeContent[], u: Understanding): Ranked[] {
  const terms = u.name ? u.variants : u.keyPhrases;
  const orderWeight = u.input === "image" || !u.name ? 8 : 3;
  const n = Math.max(results.length, 1);
  return results
    .map((content, index) => {
      const both = content.matchedQueries.includes("seen") && content.matchedQueries.includes("mentioned");
      const about = u.name ? isAbout(content, u.variants) : false;
      // A real-life photo carries its background with it, so look-alikes of the
      // whole scene can outrank the thing itself. Once the photo has a name,
      // videos that name it come before videos that only look similar.
      const namedPhoto = u.input === "image" && about ? NAMED_PHOTO_BOOST : 0;
      const score =
        orderWeight * ((n - index) / n) +
        relevanceScore(content, terms) +
        (both ? 2 : 0) +
        (u.name ? 0 : 6 * wordOverlap(content, u.keyPhrases)) +
        namedPhoto;
      return { content, about, score, index };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ content, about, score }) => ({ content, about, score }));
}

/** Highest frame similarity of a full-projection row, null when frames carry no score. */
export function maxVisualScore(c: OrianeContent): number | null {
  const scores = c.media
    .flatMap((m) => m.frames ?? [])
    .map((f) => f.visualSimilarityScore)
    .filter((s): s is number => typeof s === "number");
  return scores.length ? Math.max(...scores) : null;
}

/**
 * Pin: best visual similarity for a photo; rank score (transcript relevance)
 * plus visual similarity for a description. For a photo, videos that name the
 * thing are considered first; pure look-alikes pin only when none do.
 */
export function pickPinned<T extends { score: number; visualScore: number | null; about?: boolean }>(
  candidates: T[],
  input: "image" | "text",
): T | null {
  if (candidates.length === 0) return null;
  const named = input === "image" ? candidates.filter((t) => t.about) : [];
  const top = named.length > 0 ? named : candidates;
  const value = (t: T) => (input === "image" ? (t.visualScore ?? -1) * 100 + t.score * 0.01 : t.score + 3 * (t.visualScore ?? 0));
  return top.reduce((best, t) => (value(t) > value(best) ? t : best), top[0]);
}

function snippet(text: string, term: string, radius = 90): string {
  const flat = collapseWhitespace(text);
  const at = flat.toLowerCase().indexOf(term.toLowerCase());
  if (at < 0 || flat.length <= radius * 2) return flat.slice(0, radius * 2);
  const start = Math.max(0, flat.lastIndexOf(" ", Math.max(0, at - radius)) + 1);
  const endSpace = flat.indexOf(" ", at + term.length + radius);
  return flat.slice(start, endSpace < 0 ? undefined : endSpace);
}

/** The real line that made the video match: transcript chunk, on-screen text, then caption. */
export function findMatchLine(c: OrianeContent, terms: string[]): MatchLine | null {
  if (terms.length === 0) return null;
  const chunks = c.media.flatMap((m) => m.transcriptChunks ?? []);
  let bestChunk: { text: string; startSeconds: number; hits: number } | null = null;
  for (const chunk of chunks) {
    const exact = terms.some((t) => containsPhrase(chunk.text, t));
    const words = new Set(terms.flatMap((t) => normalize(t).split(" ")).filter((w) => w.length > 2));
    const chunkWords = new Set(normalize(chunk.text).split(" "));
    let hits = exact ? 100 : 0;
    for (const w of words) if (chunkWords.has(w)) hits += 1;
    if (hits > 0 && (!bestChunk || hits > bestChunk.hits)) {
      bestChunk = { text: collapseWhitespace(chunk.text), startSeconds: chunk.startSeconds, hits };
    }
  }
  if (bestChunk && bestChunk.hits >= Math.min(2, terms.length ? 2 : 1)) {
    return { text: bestChunk.text, source: "transcript", startSeconds: bestChunk.startSeconds };
  }
  const transcript = transcriptOf(c);
  for (const t of terms) {
    if (containsPhrase(transcript, t)) {
      const said = snippet(transcript, t);
      if (said) return { text: said, source: "transcript", startSeconds: null };
    }
  }
  for (const line of onScreenTextOf(c)) {
    if (terms.some((t) => containsPhrase(line, t))) {
      return { text: collapseWhitespace(line), source: "onScreenText", startSeconds: null };
    }
  }
  for (const t of terms) {
    if (c.caption && containsPhrase(c.caption, t)) {
      return { text: snippet(c.caption, t), source: "caption", startSeconds: null };
    }
  }
  if (c.caption && wordOverlap({ ...c, title: null, media: [] }, terms) >= 0.5) {
    return { text: collapseWhitespace(c.caption).slice(0, 180), source: "caption", startSeconds: null };
  }
  return null;
}

export function toVideoMatch(
  c: OrianeContent,
  u: Understanding,
  opts: { full?: OrianeContent; about: boolean },
): VideoMatch {
  const src = opts.full ?? c;
  const kinds: MatchKind[] = [];
  if (c.matchedQueries.includes("seen")) kinds.push("seen");
  if (c.matchedQueries.includes("mentioned") || opts.about) kinds.push("mentioned");
  if (kinds.length === 0) kinds.push(u.input === "image" ? "seen" : "mentioned");

  const { sponsored, reasons } = detectSponsored({
    caption: src.caption,
    title: src.title,
    transcript: transcriptOf(src),
    onScreenText: onScreenTextOf(src),
    hashtags: src.hashtags ?? [],
    mentions: (src.mentions ?? []).map((m) => m.profileHandle),
    profileHandle: src.profileHandle,
    brand: u.brand,
  });

  const frames: Frame[] = opts.full
    ? sampleFrames(opts.full.media
        .flatMap((m) => m.frames ?? [])
        .filter((f) => Boolean(f.url))
        .map((f) => ({
          url: f.url,
          timestampSeconds: f.timestampSeconds,
          visualScore: typeof f.visualSimilarityScore === "number" ? f.visualSimilarityScore : null,
        })))
    : [];
  const duration = src.media.find((m) => typeof m.duration === "number")?.duration ?? null;
  const ref = { platform: src.platform, platformId: src.platformId, profileHandle: src.profileHandle, platformType: src.platformType };

  return {
    id: src.id,
    platform: src.platform,
    platformId: src.platformId,
    profileHandle: src.profileHandle,
    profileDisplayName: src.profileDisplayName ?? null,
    profilePictureUrl: src.profilePictureUrl ?? null,
    url: postUrl(ref),
    embedUrl: embedUrl(ref),
    thumbnailUrl: src.thumbnailMediaUrl ?? null,
    title: src.title ?? null,
    caption: src.caption ?? null,
    publishedAt: src.publishedAt ?? null,
    durationSeconds: duration,
    viewsCount: src.viewsCount ?? null,
    likesCount: src.likesCount ?? null,
    commentsCount: src.commentsCount ?? null,
    match: kinds,
    visualScore: opts.full ? maxVisualScore(opts.full) : null,
    sponsored,
    sponsoredReasons: reasons,
    matchLine: findMatchLine(src, u.name ? u.variants : u.keyPhrases),
    frames,
  };
}
