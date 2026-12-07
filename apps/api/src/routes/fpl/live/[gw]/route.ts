
import { getEventLive } from "@matchday/fpl/index";
import { fplErrorResponse, parseId } from "../../_error";

export async function GET(_req: Request, ctx: { params: Promise<{ gw: string }> }) {
  const gw = parseId((await ctx.params).gw);
  if (gw === null || gw > 38) return Response.json({ error: "invalid gameweek" }, { status: 400 });
  try {
    return Response.json(await getEventLive(gw));
  } catch (err) {
    return fplErrorResponse(err);
  }
}
