# Oriane REST notes (verified against the live API)

- Base `https://connect.oriane.xyz/rest`, header `Authorization: Bearer $ORIANE_API_KEY`. Full spec: `docs/oriane-openapi.json`.
- `POST /assets` body `{"type":"text","text":"..."}` or `{"type":"image","image":{"type":"base64"|"url",...}}` (see `CreateAssetRequest.*` schemas). Returns `{data:{id:"ast_..."},metadata:{creditsConsumed:2}}`.
- `POST /contents/search`: the query tree is the JSON body; `projection`, `limit`, `sort`, `offset`, `aiSearchAnchor` are **query-string** parameters. `sort` example: `visualSimilarity:desc`.
- Response: `{data:{results:[...],aggregations}, metadata:{creditsConsumed, pagination:{totalCount, aiSearchAnchor}}}`. Errors: `{error:{code,message,context}}`.
- `id` filter shape is `{"id":{"includes":["cnt_..."],"operator":"or"}}` (a plain string array, not `{values}`).
- A full call filtered by id alone returns `matchedQueries: []` and frames without `visualSimilarityScore`. Keep `matchedQueries` from the default call, or AND the id filter with the original named query.
- Full rows: transcript, `transcriptChunks`, `frames`, `onScreenText`, and `transcriptSentimentPolarity(+Confidence)` live on `media[i]`; `popularComments[]` has `content`, `likesCount`, `sentimentPolarity`.
- Costs seen: asset 2, default x24 = 576, full x6 = 288 credits.
- Real request and response samples: `fixtures/raw/sample/` (query "Stanley Quencher"). The sample query is untuned: sorting by visual similarity on a text asset brings in loosely related videos.
