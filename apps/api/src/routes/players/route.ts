import { requestGw } from '@matchday/core/curators/request-gw';
import {playersForWeek} from '../../services/players';

export async function GET(request: Request) {
  const gw = requestGw(request);
  if (!gw) return Response.json({error:'Invalid gameweek.'},{status:400});
  return Response.json(await playersForWeek(gw));
}
