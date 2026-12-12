// Regenerates sample.json from the real Oriane responses in fixtures/raw/sample.
// Run: node src/lib/mock/build.mjs
// Every string and number in the output is copied or computed from those responses.
// The only hand-written text is the verdict line and the short claim labels below,
// which is why the UI shows a "Mock data" badge whenever NEXT_PUBLIC_USE_MOCK=1.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const raw = (f) => JSON.parse(readFileSync(join(here, "../../../fixtures/raw/sample", f), "utf8"));
const base = raw("search-default.json").data.results;
const full = new Map(raw("search-full.json").data.results.map((r) => [r.id, r]));

const NAMES = /stanley/i;
const SPONSOR_TAG = /(partner|^#ad$|gifted|sponsored|giveaway)/i;

const postUrl = (r) =>
  r.platform === "tiktok"
    ? `https://www.tiktok.com/@${r.profileHandle}/video/${r.platformId}`
    : r.platform === "instagram"
      ? `https://www.instagram.com/reel/${r.platformId}/`
      : `https://www.youtube.com/watch?v=${r.platformId}`;
const embedUrl = (r) =>
  r.platform === "tiktok"
    ? `https://www.tiktok.com/embed/v2/${r.platformId}`
    : r.platform === "instagram"
      ? `https://www.instagram.com/reel/${r.platformId}/embed`
      : `https://www.youtube.com/embed/${r.platformId}`;
const atTime = (r, s) =>
  r.platform === "youtube" && s != null ? `${postUrl(r)}&t=${Math.floor(s)}s` : postUrl(r);

function sponsoredReasons(r) {
  const out = [];
  for (const h of r.hashtags ?? []) if (SPONSOR_TAG.test(h)) out.push(h);
  const cap = r.caption ?? "";
  const code = cap.match(/\b(use code|c0de|code:)/i);
  if (code) out.push(`"${code[0]}" in caption`);
  const ad = cap.match(/(^|\s)(ad|anzeige)(\s|\/|$)/i);
  if (ad) out.push(`"${ad[2]}" in caption`);
  for (const m of r.mentions ?? []) {
    if (m.profileHandle !== r.profileHandle && /stanley/i.test(m.profileHandle)) out.push(`mentions @${m.profileHandle}`);
  }
  return [...new Set(out)];
}

function matchLine(r) {
  const f = full.get(r.id);
  const chunk = f?.media?.[0]?.transcriptChunks?.find((c) => NAMES.test(c.text));
  if (chunk) return { text: chunk.text.trim(), source: "transcript", startSeconds: chunk.startSeconds };
  const ost = (r.media?.[0]?.onScreenText ?? []).find((t) => NAMES.test(t));
  if (ost) return { text: ost.replace(/\s+/g, " ").trim(), source: "onScreenText", startSeconds: null };
  const capLine = (r.caption ?? "").split("\n").find((l) => NAMES.test(l));
  if (capLine) return { text: capLine.trim().slice(0, 220), source: "caption", startSeconds: null };
  return null;
}

function frames(r) {
  const fr = full.get(r.id)?.media?.[0]?.frames ?? [];
  const step = Math.max(1, Math.floor(fr.length / 8));
  return fr
    .filter((_, i) => i % step === 0)
    .slice(0, 8)
    .map((f) => ({ url: f.url, timestampSeconds: f.timestampSeconds, visualScore: f.visualSimilarityScore ?? null }));
}

function toMatch(r) {
  const reasons = sponsoredReasons(r);
  return {
    id: r.id,
    platform: r.platform,
    platformId: r.platformId,
    profileHandle: r.profileHandle,
    profileDisplayName: r.profileDisplayName ?? null,
    profilePictureUrl: r.profilePictureUrl ?? null,
    url: postUrl(r),
    embedUrl: embedUrl(r),
    thumbnailUrl: r.thumbnailMediaUrl ?? null,
    title: r.title ?? null,
    caption: r.caption ?? null,
    publishedAt: r.publishedAt ?? null,
    durationSeconds: r.media?.[0]?.duration ?? null,
    viewsCount: r.viewsCount ?? null,
    likesCount: r.likesCount ?? null,
    commentsCount: r.commentsCount ?? null,
    match: r.matchedQueries,
    visualScore: null,
    sponsored: reasons.length > 0,
    sponsoredReasons: reasons,
    matchLine: matchLine(r),
    frames: frames(r),
  };
}

const to100 = (p) => Math.round(((p + 1) / 2) * 100);
function weighted(rows, value, weight) {
  let sum = 0;
  let w = 0;
  let n = 0;
  for (const r of rows) {
    const v = value(r);
    const c = weight(r);
    if (v == null || !c) continue;
    sum += v * c;
    w += c;
    n += 1;
  }
  return { score: w ? to100(sum / w) : null, sampleSize: n };
}
const creatorsOf = (rows) =>
  weighted(
    rows,
    (r) => r.media?.[0]?.transcriptSentimentPolarity,
    (r) => r.media?.[0]?.transcriptSentimentPolarityConfidence,
  );
const commentsOf = (rows) =>
  weighted(
    rows,
    (r) => r.commentsGlobalSentimentPolarity,
    (r) => r.commentsGlobalSentimentPolarityConfidence,
  );
const views = (rows) => rows.reduce((s, r) => s + (r.viewsCount ?? 0), 0);

const PINNED_ID = "cnt_8ca0d06002ed9e03da3c4df029d5";
const all = base.map(toMatch);
const pinned = all.find((m) => m.id === PINNED_ID);
const matches = all.filter((m) => m.id !== PINNED_ID);

const spRows = base.filter((r) => sponsoredReasons(r).length > 0);
const orgRows = base.filter((r) => sponsoredReasons(r).length === 0);

/** Finds the verbatim quote in the real data, so a typo here fails the build instead of shipping. */
function claim(text, videoId, needle, source) {
  const r = full.get(videoId);
  if (source === "transcript") {
    const c = r.media[0].transcriptChunks.find((x) => x.text.includes(needle));
    if (!c) throw new Error(`quote not found: ${needle}`);
    return {
      text,
      quote: c.text.trim(),
      source,
      videoId,
      timestampSeconds: c.startSeconds,
      url: atTime(r, c.startSeconds),
      profileHandle: r.profileHandle,
      platform: r.platform,
    };
  }
  const c = r.popularComments.find((x) => x.content.includes(needle));
  if (!c) throw new Error(`comment not found: ${needle}`);
  return {
    text,
    quote: c.content.trim(),
    source,
    videoId,
    timestampSeconds: null,
    url: postUrl(r),
    profileHandle: r.profileHandle,
    platform: r.platform,
  };
}

const EMMA_TT = "cnt_8ca0d06002ed9e03da3c4df029d5";
const EMMA_IG = "cnt_307d1b5acf1194bfefb40b55158b";
const KYLIE_TT = "cnt_c7e2898048d8b0dfbb692d1a2992";
const KYLIE_IG = "cnt_b698ffd19b9070a8889cbbacef01";

const verdict = {
  status: "ok",
  line: "Shown mostly as a gift or a giveaway prize, rarely reviewed.",
  tone: "mixed",
  creators: { ...creatorsOf(base), source: "oriane" },
  comments: { ...commentsOf(base), source: "oriane" },
  split: {
    organic: { videos: orgRows.length, views: views(orgRows), creatorsScore: creatorsOf(orgRows).score },
    sponsored: { videos: spRows.length, views: views(spRows), creatorsScore: creatorsOf(spRows).score },
  },
  pros: [
    claim("Bought as a gift worth not sharing", EMMA_TT, "we don't need to share Stanley", "transcript"),
    claim("The colour gets praise", KYLIE_TT, "Love the color", "transcript"),
    claim("Commenters call the gifts thoughtful", EMMA_TT, "very thoughtful gifts", "comment"),
  ],
  cons: [
    claim("Appears as a free promo item, not a review", KYLIE_IG, "$0 for a Stanley Cup is crazy", "transcript"),
    claim("Featured inside a retailer's sale pitch", EMMA_IG, "biggest sale happening", "transcript"),
    claim("Needs the creator's code to get it", KYLIE_TT, "type in my code", "transcript"),
  ],
  totals: { videos: base.length, views: views(base) },
};

const few = matches.filter((m) => m.match.includes("mentioned")).slice(0, 3);
const fewRows = base.filter((r) => r.id === PINNED_ID || few.some((m) => m.id === r.id));

const out = {
  pinned,
  matches,
  verdict,
  insufficient: {
    matches: few,
    verdict: { status: "insufficient", totals: { videos: fewRows.length, views: views(fewRows) } },
  },
};
writeFileSync(join(here, "sample.json"), JSON.stringify(out, null, 1) + "\n");
console.log(
  `sample.json: ${all.length} videos, creators ${verdict.creators.score} (n=${verdict.creators.sampleSize}), comments ${verdict.comments.score} (n=${verdict.comments.sampleSize}), sponsored ${spRows.length}`,
);
for (const m of all) if (m.sponsored) console.log("  sponsored", m.profileHandle, m.sponsoredReasons);
for (const m of all) if (m.matchLine) console.log("  line", m.profileHandle, m.matchLine.source, m.matchLine.text.slice(0, 60));
