import { CHIPS, type ChipsResponse } from "@/lib/contract";

export function GET() {
  return Response.json({ chips: CHIPS } satisfies ChipsResponse);
}
