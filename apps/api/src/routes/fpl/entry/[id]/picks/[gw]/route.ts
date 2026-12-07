
import { getEntryPicks } from "@matchday/fpl/index";
import { fplErrorResponse, parseId } from "../../../../_error";

/** Picks for an entry + GW, or { picks: null } before the deadline (FPL hides them). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string; gw: string }> }) {
  const p = await ctx.params;
  const id = parseId(p.id);
  const gw = parseId(p.gw);
  if (id === null || gw === null || gw > 38) return Response.json({ error: "invalid id or gameweek" }, { status: 400 });
  try {
    const r = await getEntryPicks(id, gw);
    if (!r) return Response.json({ picks: null });
    return Response.json({
      gw,
      picks: r.picks.map((x) => ({ element: x.element, multiplier: x.multiplier, is_captain: x.is_captain })),
      chip: r.active_chip,
      transferCost: r.entry_history?.event_transfers_cost ?? 0,
    });
  } catch (err) {
    return fplErrorResponse(err);
  }
}
