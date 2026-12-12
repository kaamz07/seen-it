import assert from "node:assert/strict";
import { test } from "node:test";
import type { Understanding } from "../contract";
import type { Llm } from "./llm";
import type { OrianeContent } from "./oriane-types";
import { buildSearchQuery } from "./query";
import { dedupeCrossPosts, findMatchLine, isAbout, sampleFrames, pickPinned, rankResults, relevanceScore, toVideoMatch } from "./rank";
import { guessBrandDomain, matchesThing, rankProductPages, recheckProduct, toProductInfo } from "./product";
import { CHIP_FIXTURES } from "../../../fixtures/chips";
import { detectSponsored } from "./sponsored";
import { finalizeUnderstanding } from "./understand";
import { embedUrl, postUrl, urlAtTimestamp } from "./urls";
import {
  buildEvidence,
  buildVerdict,
  commentsMeter,
  creatorsMeter,
  locateTranscriptQuote,
  polarityToScore,
  toneFor,
  verifyClaim,
  verifyClaims,
  weightedPolarity,
} from "./verdict";

function video(over: Partial<OrianeContent> & { transcript?: string; polarity?: number | null; confidence?: number | null } = {}): OrianeContent {
  const { transcript, polarity, confidence, ...rest } = over;
  return {
    id: "cnt_1",
    matchedQueries: ["mentioned"],
    platform: "tiktok",
    profileHandle: "creator",
    profileDisplayName: "Creator",
    platformType: "video",
    title: null,
    caption: null,
    thumbnailMediaUrl: null,
    publishedAt: null,
    viewsCount: 1000,
    likesCount: 10,
    commentsCount: 1,
    hashtags: [],
    mentions: [],
    platformId: "123",
    profilePictureUrl: null,
    media: [
      {
        type: "video",
        duration: 30,
        transcript: transcript ?? null,
        transcriptSentimentPolarity: polarity === undefined ? 0.5 : polarity,
        transcriptSentimentPolarityConfidence: confidence === undefined ? 0.9 : confidence,
      },
    ],
    commentsGlobalSentimentPolarity: 0.2,
    commentsGlobalSentimentPolarityConfidence: 0.5,
    ...rest,
  };
}

const thing: Understanding = {
  input: "text",
  name: "Stanley Quencher",
  brand: "Stanley",
  category: "tumbler",
  variants: ["Stanley Quencher", "Stanley cup", "Stanley tumbler"],
  visualDescription: "an insulated tumbler with a handle and straw",
  isVideoHunt: false,
  keyPhrases: [],
};

const sponsoredBase = { caption: null, hashtags: [], mentions: [], profileHandle: "someone", brand: "Stanley" };

test("sponsored: ad, gifted and partner hashtags", () => {
  assert.deepEqual(detectSponsored({ ...sponsoredBase, hashtags: ["#ad"] }), { sponsored: true, reasons: ["#ad"] });
  assert.equal(detectSponsored({ ...sponsoredBase, hashtags: ["#gifted"] }).sponsored, true);
  assert.equal(detectSponsored({ ...sponsoredBase, hashtags: ["#DKSpartner"] }).sponsored, true);
  assert.equal(detectSponsored({ ...sponsoredBase, hashtags: ["#adidas", "#stanleycup", "#padthai"] }).sponsored, false);
});

test("sponsored: use code and paid partnership wording", () => {
  assert.deepEqual(detectSponsored({ ...sponsoredBase, caption: "Use code EMMA10 for 10% off" }).reasons, ["use code"]);
  assert.equal(detectSponsored({ ...sponsoredBase, transcript: "use my code at checkout" }).sponsored, true);
  assert.equal(detectSponsored({ ...sponsoredBase, caption: "Paid partnership with Target" }).sponsored, true);
  assert.equal(detectSponsored({ ...sponsoredBase, caption: "Anzeige/ GEWINNSPIEL" }).sponsored, true);
  assert.deepEqual(detectSponsored({ ...sponsoredBase, caption: "she wants her Stanley in Fig Gloss. 🍇🍂 ad The new Fall" }).reasons, ["ad"]);
  assert.equal(detectSponsored({ ...sponsoredBase, caption: "I saw an ad The other day" }).sponsored, false);
  assert.equal(detectSponsored({ ...sponsoredBase, caption: "new colour drop #ad" }).sponsored, true);
  assert.equal(detectSponsored({ ...sponsoredBase, caption: "I had a bad day, add ice and it is fine" }).sponsored, false);
});

test("sponsored: the brand's own handle, mentioned or posting", () => {
  assert.deepEqual(detectSponsored({ ...sponsoredBase, mentions: ["stanley_brand"] }).reasons, ["mentions @stanley_brand"]);
  assert.deepEqual(detectSponsored({ ...sponsoredBase, profileHandle: "stanley1913" }).reasons, ["posted by @stanley1913"]);
  assert.equal(detectSponsored({ ...sponsoredBase, mentions: ["owala"] }).sponsored, false);
  assert.equal(detectSponsored({ ...sponsoredBase, brand: null, mentions: ["stanley_brand"] }).sponsored, false);
});

test("scoring: polarity maps to 0..100 and is confidence weighted", () => {
  assert.equal(polarityToScore(-1), 0);
  assert.equal(polarityToScore(0), 50);
  assert.equal(polarityToScore(1), 100);
  const w = weightedPolarity([
    { polarity: 1, confidence: 0.9 },
    { polarity: -1, confidence: 0.1 },
    { polarity: null, confidence: null },
    { polarity: 0, confidence: 0 },
  ]);
  assert.ok(Math.abs(w.polarity! - 0.8) < 1e-9);
  assert.equal(w.sampleSize, 2);
  assert.equal(weightedPolarity([{ polarity: null, confidence: null }]).polarity, null);
});

test("scoring: meters ignore videos without signal", () => {
  const vids = [video({ polarity: 1, confidence: 1 }), video({ polarity: null, confidence: null, commentsGlobalSentimentPolarity: 0, commentsGlobalSentimentPolarityConfidence: 0 })];
  assert.deepEqual(creatorsMeter(vids), { score: 100, source: "oriane", sampleSize: 1 });
  assert.deepEqual(commentsMeter(vids), { score: 60, source: "oriane", sampleSize: 1 });
  assert.equal(creatorsMeter([video({ polarity: null })]).score, null);
});

test("scoring: tone", () => {
  assert.equal(toneFor(80, 70), "good");
  assert.equal(toneFor(90, 40), "mixed");
  assert.equal(toneFor(30, 35), "bad");
  assert.equal(toneFor(null, null), "mixed");
});

test("ranking: about-ness needs the name written or said", () => {
  assert.equal(isAbout(video({ caption: "My new Stanley Cup!" }), thing.variants), true);
  assert.equal(isAbout(video({ transcript: "this stanley tumbler keeps ice for days, I take my stanley tumbler everywhere" }), thing.variants), true);
  assert.equal(isAbout(video({ caption: "day in my life", transcript: "grabbed my stanley cup and went to the gym" }), thing.variants), false);
  assert.equal(isAbout(video({ hashtags: ["#StanleyCup"] }), thing.variants), true);
  assert.equal(isAbout(video({ caption: "Holiday shopping done", transcript: "I got Stanley a gift" }), thing.variants), false);
  assert.equal(isAbout(video({ caption: "stanleycupboards" }), thing.variants), false);
});

test("ranking: videos naming the thing outrank loose matches, ties keep Oriane order", () => {
  const loose = video({ id: "loose", matchedQueries: ["seen"], caption: "Holiday haul" });
  const said = video({ id: "said", transcript: "the stanley cup is worth it. I love my stanley cup" });
  const titled = video({ id: "titled", caption: "Stanley Quencher review", transcript: "this Stanley Quencher leaks" });
  const ranked = rankResults([loose, said, titled], thing);
  assert.deepEqual(ranked.map((r) => r.content.id), ["titled", "said", "loose"]);
  assert.deepEqual(ranked.map((r) => r.about), [true, true, false]);
  assert.ok(relevanceScore(titled, thing.variants) > relevanceScore(said, thing.variants));
  const same = rankResults([video({ id: "a" }), video({ id: "b" })], thing);
  assert.deepEqual(same.map((r) => r.content.id), ["a", "b"]);
});

test("ranking: pin by visual score for photos, relevance plus visual for text", () => {
  const top = [
    { id: "a", score: 9, visualScore: 0.5 },
    { id: "b", score: 5, visualScore: 0.95 },
  ];
  assert.equal(pickPinned(top, "image")!.id, "b");
  assert.equal(pickPinned(top, "text")!.id, "a");
  assert.equal(pickPinned([], "text"), null);
});

test("ranking: a named photo puts videos that name the thing before look-alikes", () => {
  const photo = { ...thing, input: "image" as const };
  const lookalike = video({ id: "lookalike", caption: "my desk setup", matchedQueries: ["seen"] });
  const named = video({ id: "named", caption: "Stanley Quencher review", matchedQueries: ["mentioned"] });
  const ranked = rankResults([lookalike, lookalike, lookalike, named].map((v, i) => ({ ...v, id: i === 3 ? "named" : `l${i}` })), photo);
  assert.equal(ranked[0].content.id, "named");
  const cards = [
    { id: "lookalike", score: 8, visualScore: 1, about: false },
    { id: "named", score: 25, visualScore: 0.7, about: true },
  ];
  assert.equal(pickPinned(cards, "image")!.id, "named");
  assert.equal(pickPinned([cards[0]], "image")!.id, "lookalike");
});

test("product: only the brand's own domain is official, price needs an amount and a currency", () => {
  const results = [
    { url: "https://www.amazon.com/dp/B0", title: "Stanley Quencher", relevance: "high" as const },
    { url: "https://www.stanley1913.com/products/quencher", title: "The Quencher", relevance: "high" as const },
    { url: "http://insecure.example/x", relevance: "high" as const },
  ];
  const own = rankProductPages(
    [{ url: "https://stanley-cups.com/products/q", relevance: "high" as const }, ...results],
    "stanley1913.com",
  )[0];
  assert.deepEqual([own.site, own.official], ["stanley1913.com", true]);
  const other = rankProductPages(results, null)[0];
  assert.deepEqual([other.site, other.official], ["amazon.com", false]);
  assert.deepEqual(rankProductPages([{ url: "https://blog.example/x", relevance: "low" }], null), []);
  assert.equal(guessBrandDomain([{ url: "https://www.dyson.com/airwrap" }, { url: "https://dyson.my/x" }], "Dyson"), "dyson.com");
  assert.equal(guessBrandDomain([{ url: "https://dyson.my/x" }], "Dyson"), null);
  const priced = toProductInfo(own, { name: "Quencher", price: "35.00", regularPrice: 45, currency: "USD", availability: "in_stock" });
  assert.deepEqual([priced.price, priced.currency, priced.regularPrice], [35, "USD", 45]);
  const noCurrency = toProductInfo(own, { price: 35, currency: null });
  assert.deepEqual([noCurrency.price, noCurrency.currency, noCurrency.name], [null, null, "The Quencher"]);
  assert.equal(toProductInfo(own, null).url, "https://www.stanley1913.com/products/quencher");
});

test("product: a page must match the brand and the category, or nothing is shown", () => {
  const prime = { name: "Prime energy drink", brand: "Prime", category: "energy drink" };
  const video = { url: "https://www.primevideo.com/detail/The-Boys/0KRGHGZCHKS920ZQGY5LBRF7MA", site: "primevideo.com", title: "Prime Video: The Boys - Season 1" };
  assert.equal(matchesThing(prime, video, null), false);
  assert.equal(matchesThing(prime, video, { name: "The Boys" }), false);
  const drink = { url: "https://drinkprime.com/products/blue-raspberry", site: "drinkprime.com", title: "Blue Raspberry" };
  assert.equal(matchesThing(prime, drink, null), false, "unsure: nothing says what it is");
  assert.equal(matchesThing(prime, drink, { name: "PRIME Energy Blue Raspberry" }), true);
  const dyson = { name: "Dyson Airwrap", brand: "Dyson", category: "hair styling tool" };
  assert.equal(matchesThing(dyson, { url: "https://www.dyson.com/vacuum-cleaners/cordless/v15", site: "dyson.com", title: "Dyson V15 Detect" }, null), false);
  assert.equal(matchesThing(dyson, { url: "https://www.dyson.com/hair-care/hair-stylers/airwrap", site: "dyson.com", title: null }, null), true);
  assert.equal(matchesThing(dyson, { url: "https://www.amazon.com/dp/B0", site: "amazon.com", title: "Hair styling tool, 6-in-1" }, null), false, "category without the brand");
  assert.equal(matchesThing({ ...dyson, brand: null }, { url: "https://www.dyson.com/airwrap", site: "dyson.com", title: "Dyson Airwrap" }, null), false);
});

test("product: every product card saved with the example chips passes the guard", () => {
  for (const [id, r] of Object.entries(CHIP_FIXTURES)) {
    if (!r.product) continue;
    assert.equal(recheckProduct(r.understanding, r.product), r.product, id);
  }
  const dyson = CHIP_FIXTURES["dyson-airwrap"];
  const wrong = { ...dyson.product!, url: "https://www.dyson.com/vacuum-cleaners/v15", name: "Dyson V15 Detect" };
  assert.equal(recheckProduct(dyson.understanding, wrong), null, "a saved card the guard rejects is dropped");
  assert.equal(recheckProduct(dyson.understanding, null), null);
});

test("match line comes from the real transcript chunk", () => {
  const v = video({
    media: [{ type: "video", duration: 20, transcript: "hi. my stanley cup is great", transcriptChunks: [{ startSeconds: 0, text: "hi." }, { startSeconds: 4.2, text: "my stanley cup is great" }] }],
  });
  assert.deepEqual(findMatchLine(v, thing.variants), { text: "my stanley cup is great", source: "transcript", startSeconds: 4.2 });
  assert.equal(findMatchLine(video({ caption: "Stanley Cup restock!" }), thing.variants)?.source, "caption");
  assert.equal(findMatchLine(video({ caption: "nothing here" }), thing.variants), null);
});

test("urls are built from platform ids", () => {
  const yt = { platform: "youtube" as const, platformId: "abc123", profileHandle: "x", platformType: "video" };
  const tt = { platform: "tiktok" as const, platformId: "777", profileHandle: "emma", platformType: "video" };
  const ig = { platform: "instagram" as const, platformId: "DfpZ", profileHandle: "k", platformType: "reel" };
  assert.equal(postUrl(yt), "https://www.youtube.com/watch?v=abc123");
  assert.equal(embedUrl(yt), "https://www.youtube.com/embed/abc123");
  assert.equal(urlAtTimestamp(yt, 42.7), "https://www.youtube.com/watch?v=abc123&t=42s");
  assert.equal(urlAtTimestamp({ ...yt, platformType: "short" }, 12), "https://www.youtube.com/shorts/abc123?t=12s");
  assert.equal(postUrl(tt), "https://www.tiktok.com/@emma/video/777");
  assert.equal(embedUrl(tt), "https://www.tiktok.com/player/v1/777");
  assert.equal(urlAtTimestamp(tt, 42), "https://www.tiktok.com/@emma/video/777");
  assert.equal(postUrl(ig), "https://www.instagram.com/reel/DfpZ/");
  assert.equal(embedUrl(ig), "https://www.instagram.com/reel/DfpZ/embed/");
});

const evidenceVideo = video({
  id: "cnt_ev",
  platform: "youtube",
  platformId: "yt1",
  caption: "Stanley Quencher review",
  media: [
    {
      type: "video",
      duration: 60,
      transcriptChunks: [
        { startSeconds: 0, text: "So I bought the Stanley Quencher and the ice" },
        { startSeconds: 5.5, text: "lasted two whole   days. But the lid leaks in my bag." },
      ],
    },
  ],
  popularComments: [{ content: "Mine leaked everywhere, never again" }],
});
const evidence = buildEvidence([evidenceVideo]);

test("quotes: verbatim across chunk boundaries, timestamp of the starting chunk", () => {
  assert.equal(locateTranscriptQuote("the ice lasted two whole days", evidence[0].chunks), 0);
  assert.equal(locateTranscriptQuote("But the lid leaks in my bag.", evidence[0].chunks), 5.5);
  assert.equal(locateTranscriptQuote("the ice lasted three whole days", evidence[0].chunks), null);
  assert.equal(locateTranscriptQuote("the lid Leaks in my bag", evidence[0].chunks), null);
  assert.equal(locateTranscriptQuote("leaks", evidence[0].chunks), null);
});

test("quotes: claims that are not verbatim, or cite the wrong source, are dropped", () => {
  const ok = verifyClaim({ text: "Lid leaks", quote: "the lid leaks in my bag", source: "transcript", video: "v1" }, evidence);
  assert.deepEqual(ok, {
    text: "Lid leaks",
    quote: "the lid leaks in my bag",
    source: "transcript",
    videoId: "cnt_ev",
    timestampSeconds: 5.5,
    url: "https://www.youtube.com/watch?v=yt1&t=5s",
    profileHandle: "creator",
    platform: "youtube",
  });
  assert.equal(verifyClaim({ text: "x", quote: "it is the best cup ever made", source: "transcript", video: "v1" }, evidence), null);
  assert.equal(verifyClaim({ text: "x", quote: "the lid leaks in my bag", source: "comment", video: "v1" }, evidence), null);
  assert.equal(verifyClaim({ text: "x", quote: "the lid leaks in my bag", source: "transcript", video: "v9" }, evidence), null);
  const comment = verifyClaim({ text: "Leaks", quote: "Mine leaked everywhere", source: "comment", video: "v1" }, evidence);
  assert.equal(comment?.timestampSeconds, null);
  assert.equal(comment?.url, "https://www.youtube.com/watch?v=yt1");
  const many = verifyClaims(
    [
      { text: "a", quote: "invented quote that is not there", source: "transcript", video: "v1" },
      { text: "b", quote: "the lid leaks in my bag", source: "transcript", video: "v1" },
      { text: "c", quote: "the lid leaks in my bag", source: "transcript", video: "v1" },
    ],
    evidence,
  );
  assert.equal(many.length, 1);
});

function fakeLlm(answers: Record<string, unknown>): Llm & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    async json<T>(req: { toolName: string }) {
      calls.push(req.toolName);
      return answers[req.toolName] as T;
    },
  };
}

test("verdict: under five videos says so and calls no model", async () => {
  const llm = fakeLlm({});
  const about = [1, 2, 3, 4].map((i) => video({ id: `c${i}`, viewsCount: 100 }));
  const v = await buildVerdict({ understanding: thing, about, aboutFull: about, sponsoredIds: new Set(), llm });
  assert.deepEqual(v, { status: "insufficient", totals: { videos: 4, views: 400 } });
  assert.deepEqual(llm.calls, []);
  const hunt = await buildVerdict({ understanding: { ...thing, name: null, isVideoHunt: true }, about: [], aboutFull: [], sponsoredIds: new Set(), llm });
  assert.deepEqual(hunt, { status: "not_applicable" });
});

test("verdict: Oriane sentiment, organic/sponsored split, only verified claims survive", async () => {
  const llm = fakeLlm({
    write_verdict: {
      line: "Keeps ice for days but the lid leaks.",
      pros: [{ text: "Ice lasts days", quote: "the ice lasted two whole days", source: "transcript", video: "v1" }],
      cons: [
        { text: "Made up", quote: "it broke after one week of use", source: "transcript", video: "v1" },
        { text: "Leaks", quote: "Mine leaked everywhere", source: "comment", video: "v1" },
      ],
    },
  });
  const about = [evidenceVideo, ...[1, 2, 3, 4].map((i) => video({ id: `c${i}`, polarity: 1, confidence: 1, viewsCount: 500 }))];
  const v = await buildVerdict({ understanding: thing, about, aboutFull: [evidenceVideo], sponsoredIds: new Set(["c1"]), llm });
  assert.equal(v.status, "ok");
  if (v.status !== "ok") return;
  assert.equal(v.line, "Keeps ice for days but the lid leaks.");
  assert.deepEqual(v.creators, { score: 100, source: "oriane", sampleSize: 4 });
  assert.equal(v.comments.source, "oriane");
  assert.deepEqual(v.split.sponsored, { videos: 1, views: 500, creatorsScore: 100 });
  assert.equal(v.split.organic.videos, 4);
  assert.deepEqual(v.totals, { videos: 5, views: 3000 });
  assert.equal(v.pros.length, 1);
  assert.deepEqual(v.cons.map((c) => c.quote), ["Mine leaked everywhere"]);
  assert.deepEqual(llm.calls, ["write_verdict"]);
});

test("verdict: null Oriane sentiment falls back to the model and is labelled llm", async () => {
  const llm = fakeLlm({
    score_sentiment: { videos: [{ video: "v1", creator: 0.5, comments: -0.5 }, { video: "v7", creator: 1, comments: 1 }] },
    write_verdict: { line: "", pros: [], cons: [] },
  });
  const blank = { polarity: null, confidence: null, commentsGlobalSentimentPolarity: null, commentsGlobalSentimentPolarityConfidence: null };
  const about = [{ ...evidenceVideo, ...{ commentsGlobalSentimentPolarity: null } }, ...[1, 2, 3, 4].map((i) => video({ id: `c${i}`, ...blank }))];
  const v = await buildVerdict({ understanding: thing, about, aboutFull: [about[0]], sponsoredIds: new Set(), llm });
  assert.equal(v.status, "ok");
  if (v.status !== "ok") return;
  assert.deepEqual(v.creators, { score: 75, source: "llm", sampleSize: 1 });
  assert.deepEqual(v.comments, { score: 25, source: "llm", sampleSize: 1 });
  assert.equal(v.line, "Stanley Quencher: creators score it 75 out of 100, comments 25 out of 100.");
});

test("query: named seen and mentioned subqueries, mention needs a loose visual match", () => {
  const { query, sort } = buildSearchQuery(thing, "ast_x");
  assert.equal(sort, "transcriptRelevance:desc,visualSimilarity:desc");
  assert.deepEqual(query.queries!.map((q) => q.name), ["seen", "mentioned"]);
  assert.equal(query.queries![1].filters!.visualSimilarity!.includes.values[0].minScore, 0.6);
  assert.deepEqual(query.queries![1].queries![0].filters!.transcript!.includesExactly!.values, thing.variants);
  const detail = buildSearchQuery({ ...thing, input: "image" }, "ast_x", ["cnt_a"]);
  assert.equal(detail.sort, "transcriptRelevance:desc,visualSimilarity:desc");
  assert.equal(buildSearchQuery({ ...thing, input: "image", name: null, variants: [] }, "ast_x").sort, "visualSimilarity:desc");
  assert.deepEqual(detail.query.queries![0].filters!.id, { includes: ["cnt_a"], operator: "or" });
});

test("understanding: no name means a video hunt; variants deduped and include the name", () => {
  const u = finalizeUnderstanding({ name: " Owala ", variants: ["owala", "Owala bottle", "ab"], isVideoHunt: false }, "text", "owala");
  assert.deepEqual(u.variants, ["Owala", "Owala bottle"]);
  assert.equal(u.isVideoHunt, false);
  assert.equal(finalizeUnderstanding({ name: null, variants: ["x y z"] }, "text", "a guy").isVideoHunt, true);
  assert.deepEqual(finalizeUnderstanding({ name: null, variants: ["x y z"] }, "text", "a guy").variants, []);
});

test("cards: match kinds and sponsored reasons flow through", () => {
  const m = toVideoMatch(video({ matchedQueries: ["seen", "mentioned"], caption: "Stanley Cup haul, use code HI", platformId: "9" }), thing, { about: true });
  assert.deepEqual(m.match, ["seen", "mentioned"]);
  assert.equal(m.sponsored, true);
  assert.equal(m.url, "https://www.tiktok.com/@creator/video/9");
  assert.deepEqual(m.frames, []);
});

test("ranking: cross-posts of one video are collapsed, long frame lists sampled around the best frame", () => {
  const rows = [
    { content: video({ id: "ig", platform: "instagram", caption: "Butter squishy Stanley cup" }) },
    { content: video({ id: "tt", platform: "tiktok", caption: "Butter squishy Stanley cup " }) },
    { content: video({ id: "other", profileHandle: "else", profileDisplayName: "Else", caption: "Butter squishy Stanley cup" }) },
  ];
  assert.deepEqual(dedupeCrossPosts(rows).map((r) => r.content.id), ["ig", "other"]);
  const frames = Array.from({ length: 50 }, (_, i) => ({ url: `f${i}`, timestampSeconds: i, visualScore: i === 23 ? 0.9 : 0.1 }));
  const sampled = sampleFrames(frames);
  assert.equal(sampled.length, 8);
  assert.ok(sampled.some((f) => f.url === "f23"));
  assert.deepEqual(sampled.map((f) => f.timestampSeconds), [...sampled.map((f) => f.timestampSeconds)].sort((a, b) => a - b));
});

test("request: the image type is read from the bytes, not the declared type", async () => {
  const { validateRequest } = await import("./pipeline");
  const webp = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBPVP8 "), Buffer.alloc(8)]).toString("base64");
  assert.equal(validateRequest({ imageBase64: webp, imageMediaType: "image/jpeg" }).imageMediaType, "image/webp");
  assert.throws(() => validateRequest({ imageBase64: Buffer.from("not an image at all").toString("base64"), imageMediaType: "image/png" }));
});
