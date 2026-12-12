# Seen It

Show it or describe it. See the videos, and whether it's worth it.

Live: https://seen-it-iota.vercel.app

Point the camera at a thing, upload a screenshot, or type what you remember. Seen It finds the TikTok, Instagram and YouTube videos that show it or talk about it, pins the one you most likely saw, and gives a verdict built only from what creators said and what commenters wrote.

## Flows

1. **Capture**: camera (`getUserMedia`, with a file-input fallback), photo upload, or text. Ten example chips load instantly from committed fixtures.
2. **Results**: a pinned "Is this the one you saw?" card with frame strip and the matching line, then a grid of other matches labelled Seen or Mentioned, with a platform filter.
3. **Verdict**: one verdict line, "Creators say" and "Comments say" meters, organic vs sponsored split, three pros and three cons. Every claim carries a real quote that opens its source video. With fewer than five videos about the thing, it says there is not enough data instead.

## How it works

```
client (React)  --POST /api/search (NDJSON stream)-->  server pipeline
                                                        1. understand  Anthropic: name, spellings, visual description
                                                        2. asset       Oriane POST /assets
                                                        3. search      Oriane POST /contents/search, default projection, limit 24
                                                        4. details     same query, full projection, top 6 ids
                                                        5. verdict     sentiment from Oriane fields + Anthropic picks quotes
```

- `src/lib/contract.ts` is the typed contract shared by client and server.
- `src/lib/server/` holds everything that touches Oriane or Anthropic. It is marked `server-only`; no key reaches the client bundle.
- `src/components/` holds the three flows. Design decisions and Mobbin references are in `DESIGN.md`.

### Oriane usage

- One search sends two named subqueries: `seen` (visual similarity to the asset) and `mentioned` (the name's spellings said, written on screen, or in the caption). `matchedQueries` on each row becomes the Seen and Mentioned labels.
- A photo ranks by visual similarity. A named thing ranks by transcript relevance, then visual similarity. A described scene ranks by visual similarity plus word overlap with the description.
- A video only counts toward the verdict when its own text names the thing; the search match alone is not trusted.
- Quotes the LLM proposes are checked against the real transcript or comment text in code, and dropped if they are not found verbatim. Timestamps come from the transcript chunk.
- Sponsored is detected from disclosure hashtags and phrases in the caption and transcript.
- Cost per live search is about 866 credits (2 asset, 576 search, 288 details). Every Oriane response is cached by request hash and `metadata.creditsConsumed` is logged with a running total.

Verified API notes are in `docs/oriane-notes.md`.

## Run locally

```
npm install
ORIANE_API_KEY=... ANTHROPIC_API_KEY=... CONTEXT_DEV_API_KEY=... npm run dev
```

- `npm test` runs the pure-logic tests (ranking, sponsored detection, quote verification, scoring).
- `npm run fixtures` re-runs the real pipeline for the example chips and rewrites `fixtures/chips/`. Responses are cached in `fixtures/cache/`, so an unchanged re-run costs no credits.
- `NEXT_PUBLIC_USE_MOCK=1` runs the interface on sample data without keys.

## Known limits

- TikTok and Instagram play through their official embeds where the platform allows it; otherwise the card opens the original post.
- Results are only as fresh and as broad as Oriane's index. A described scene that is not indexed returns look-alikes.
- The live-search cache is in memory and on the function's temp disk, so it does not persist across deployments.
