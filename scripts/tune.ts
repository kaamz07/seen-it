// Dev-only: try a query on the cheap `basic` projection and print what comes back.
// usage: tsx scripts/tune.ts '<asset text>' '<query json with $ASSET>' [sort] [limit]
import { createAsset, searchContents, creditsRunningTotal } from "../src/lib/server/oriane";

async function main() {
  const [assetText, queryJson, sort, limit] = process.argv.slice(2);
  const asset = await createAsset({ type: "text", text: assetText });
  const query = JSON.parse(queryJson.replaceAll("$ASSET", asset.response.data.id));
  const res = await searchContents(query, { projection: "basic", limit: Number(limit ?? 24), sort });
  console.log("total", res.response.metadata.pagination?.totalCount);
  for (const r of res.response.data.results) {
    console.log(r.platform.padEnd(9), r.matchedQueries.join("+").padEnd(15), (r.title ?? "").slice(0, 40), "|", (r.caption ?? "").replace(/\s+/g, " ").slice(0, 90));
  }
  console.log("credits this run", creditsRunningTotal());
}
main().catch((e) => { console.error(e); process.exit(1); });
