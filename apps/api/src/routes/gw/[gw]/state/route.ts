import {gameweekState} from '../../../../services/gameweek';

export async function GET(_req: Request, ctx: {params: Promise<{gw: string}>}) {
  try {
    const body = await gameweekState((await ctx.params).gw);
    return body ? Response.json(body) : Response.json({error: 'unknown gameweek'}, {status: 404});
  } catch (error) {
    return Response.json({error: error instanceof Error ? error.message : 'failed'}, {status: 502});
  }
}
