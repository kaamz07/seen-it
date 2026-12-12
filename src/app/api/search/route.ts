import type { SearchEvent } from "@/lib/contract";
import { runSearch, toErrorEvent, validateRequest } from "@/lib/server/pipeline";

export const maxDuration = 60;
export const runtime = "nodejs";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (e: SearchEvent) => controller.enqueue(enc.encode(JSON.stringify(e) + "\n"));
      try {
        await runSearch(validateRequest(body), emit);
      } catch (error) {
        console.error("[search] failed", error);
        emit(toErrorEvent(error));
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
