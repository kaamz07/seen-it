import { CHIPS } from "@/lib/contract";
import { loadChipFixture } from "@/lib/fixtures";

export async function GET(_req: Request, ctx: RouteContext<"/api/chips/[id]">) {
  const { id } = await ctx.params;
  if (!CHIPS.some((c) => c.id === id)) {
    return Response.json({ error: "Unknown chip" }, { status: 404 });
  }
  const result = loadChipFixture(id);
  if (!result) {
    return Response.json({ error: "Fixture missing" }, { status: 404 });
  }
  return Response.json(result);
}
