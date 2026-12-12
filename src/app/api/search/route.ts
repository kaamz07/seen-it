import type { SearchEvent, SearchRequest } from "@/lib/contract";

export const maxDuration = 60;

// Foundation stub. The data layer replaces the body with the real pipeline
// and keeps the same NDJSON event contract.
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as SearchRequest | null;
  const events: SearchEvent[] =
    !body || (!body.text?.trim() && !body.imageBase64)
      ? [{ type: "error", code: "bad_input", message: "Add a photo or tell us what you saw." }]
      : [{ type: "error", code: "internal", message: "Live search is not wired up yet." }];
  const stream = new ReadableStream({
    start(controller) {
      const enc = new TextEncoder();
      for (const e of events) controller.enqueue(enc.encode(JSON.stringify(e) + "\n"));
      controller.close();
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
