import type { Bootstrap, ElementSummary } from "../fpl/types";
import { epForGw } from "../markets/global";
import { mapLimit } from "../map-limit";
import { matchupDistribution, playerDistribution } from "../pricing/distributions";
import { probOverLine, toBps } from "../pricing/probability";
import type { CuratedTeam, MatchupMeta } from "./types";

export async function priceMatchup(meta: MatchupMeta, gw: number, deps: { bootstrap: Bootstrap; summary: (id: number) => Promise<ElementSummary> }) {
  const ids = [...new Set([...meta.a.players, ...meta.b.players])];
  const distributions = await mapLimit(ids, 4, async id => {
    const element = deps.bootstrap.elements.find(row => row.id === id);
    if (!element) throw new Error(`Unknown player ${id}`);
    const {history} = await deps.summary(id);
    return [id, playerDistribution(history, epForGw(element, deps.bootstrap, gw), element.element_type)] as const;
  });
  const picks = (team: CuratedTeam) => team.players.map(element => ({element, multiplier: element === team.captain ? 2 : 1}));
  const {mu, sd} = matchupDistribution(picks(meta.a), picks(meta.b), new Map(distributions));
  const fairProb = probOverLine(mu, sd, 0.5);
  return {fairProb, initialPriceBps: toBps(fairProb), mu, sd};
}
