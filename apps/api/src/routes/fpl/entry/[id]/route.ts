
import { getEntry } from "@matchday/fpl/index";
import { fplErrorResponse, parseId } from "../../_error";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = parseId((await ctx.params).id);
  if (id === null) return Response.json({ error: "invalid entry id" }, { status: 400 });
  try {
    return Response.json(await getEntry(id));
  } catch (err) {
    return fplErrorResponse(err);
  }
}
