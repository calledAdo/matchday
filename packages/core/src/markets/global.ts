import { currentAndNextEvent, gwWindow } from "../fpl/helpers";
import type { Bootstrap, ElementHistoryRow, FplElement, FplEvent, Fixture } from "../fpl/types";
import { gwAverageDistribution, playerDistribution, type Dist } from "../pricing/distributions";
import { chooseLine, probAOutscoresB, probOverLine, toBps } from "../pricing/probability";
import { buildQuestion } from "./question";
import { endTsForElements } from "./timing";
import type { MarketSpec } from "./types";

/** Expected points for `gw` from bootstrap: ep_next if gw is the next GW, ep_this if it is the current one. */
export function epForGw(el: Pick<FplElement, "ep_next" | "ep_this">, bootstrap: Pick<Bootstrap, "events">, gw: number): number | null {
  const { current, next } = currentAndNextEvent(bootstrap);
  const raw = next?.id === gw ? el.ep_next : current?.id === gw ? el.ep_this : null;
  if (raw == null) return null;
  const n = parseFloat(raw);
  return Number.isFinite(n) ? n : null;
}

export const ownership = (el: Pick<FplElement, "selected_by_percent">) => parseFloat(el.selected_by_percent) || 0;

export const isMidOrFwd = (el: Pick<FplElement, "element_type">) => el.element_type === 3 || el.element_type === 4;

/** Available (status "a") and not flagged below 75% chance of playing. */
export function isAvailable(el: Pick<FplElement, "status" | "chance_of_playing_next_round">): boolean {
  if (el.status !== "a") return false;
  const c = el.chance_of_playing_next_round;
  return c == null || c >= 75;
}

/** Playable candidates: team has a fixture in the GW, and the player is available. */
export function playableCandidates(elements: FplElement[], fixtures: Pick<Fixture, "team_h" | "team_a">[]): FplElement[] {
  const teams = new Set(fixtures.flatMap((f) => [f.team_h, f.team_a]));
  return elements.filter((e) => teams.has(e.team) && isAvailable(e));
}

export function topOwnedMidFwd(elements: FplElement[], n: number): FplElement[] {
  return elements.filter(isMidOrFwd).sort((a, b) => ownership(b) - ownership(a) || a.id - b.id).slice(0, n);
}

export interface GlobalInput {
  bootstrap: Bootstrap;
  fixtures: Fixture[];
  gw: number;
  now: Date;
  /** element-summary history rows for the candidate players (missing -> position prior). */
  histories: ReadonlyMap<number, ElementHistoryRow[]>;
}

const unix = (d: Date) => Math.floor(d.getTime() / 1000);

export const CLASH_CANDIDATES = 8;
export const CLASH_TOP_EP = 4;
export const CLASH_MAX = 3;
export const CLASH_CLOSENESS = 0.25;

/** The players whose summaries the global generators need (so the caller can fetch just those). */
export function globalCandidateIds(bootstrap: Bootstrap, fixtures: Fixture[]): number[] {
  return topOwnedMidFwd(playableCandidates(bootstrap.elements, fixtures), CLASH_CANDIDATES).map((e) => e.id);
}

function distFor(el: FplElement, input: GlobalInput): Dist {
  return playerDistribution(input.histories.get(el.id) ?? [], epForGw(el, input.bootstrap, input.gw), el.element_type);
}

export function generateGlobalMarkets(input: GlobalInput): MarketSpec[] {
  const { bootstrap, fixtures, gw, now } = input;
  const win = gwWindow(fixtures);
  if (!win) return [];
  const endTs = unix(win.estimatedEnd);
  const opensAt = unix(now);
  const gwLabel = `GW${gw}`;
  const base = { gw, circle: "global" as const, opensAt, endTs };
  const markets: MarketSpec[] = [];

  const candidates = topOwnedMidFwd(playableCandidates(bootstrap.elements, fixtures), CLASH_CANDIDATES);
  const elementTeam = new Map(bootstrap.elements.map((e) => [e.id, e.team] as const));
  const endFor = (ids: number[]) => endTsForElements(ids, elementTeam, fixtures) ?? endTs;
  const dists = new Map(candidates.map((el) => [el.id, distFor(el, input)] as const));

  // captain_clash: pairs among the top players by ep, kept when the price is close to 50/50.
  const byEp = candidates
    .filter((el) => (dists.get(el.id)?.mu ?? 0) > 0)
    .sort((a, b) => dists.get(b.id)!.mu - dists.get(a.id)!.mu || a.id - b.id)
    .slice(0, CLASH_TOP_EP);
  const clashes: { a: FplElement; b: FplElement; p: number }[] = [];
  for (let i = 0; i < byEp.length; i++) {
    for (let j = i + 1; j < byEp.length; j++) {
      const [a, b] = byEp[i].id < byEp[j].id ? [byEp[i], byEp[j]] : [byEp[j], byEp[i]];
      const da = dists.get(a.id)!;
      const db = dists.get(b.id)!;
      const p = probAOutscoresB(da.mu, da.sd, db.mu, db.sd);
      if (Math.abs(p - 0.5) <= CLASH_CLOSENESS) clashes.push({ a, b, p });
    }
  }
  clashes.sort((x, y) => Math.abs(x.p - 0.5) - Math.abs(y.p - 0.5) || x.a.id - y.a.id || x.b.id - y.b.id);
  for (const { a, b, p } of clashes.slice(0, CLASH_MAX)) {
    markets.push({
      ...base,
      id: `gw${gw}:clash:${a.id}-${b.id}`,
      kind: "captain_clash",
      question: buildQuestion(`${gwLabel}: {0} outscores {1}?`, [a.web_name, b.web_name]),
      subjects: [a.id, b.id],
      fairProb: p,
      initialPriceBps: toBps(p),
      endTs: endFor([a.id, b.id]),
      resolution: { type: "player_points_compare", gw, a: a.id, b: b.id, rule: "a_gt_b_strict", source: "event_live.total_points" },
    });
  }

  // player_over: the single most-owned MID/FWD, line at the projected median.
  const top = candidates[0];
  if (top) {
    const d = dists.get(top.id)!;
    const line = chooseLine(d.mu);
    const p = probOverLine(d.mu, d.sd, line);
    markets.push({
      ...base,
      id: `gw${gw}:player_over:${top.id}`,
      kind: "player_over",
      question: buildQuestion(`${gwLabel}: {0} over ${line} pts?`, [top.web_name]),
      subjects: [top.id],
      line,
      fairProb: p,
      initialPriceBps: toBps(p),
      endTs: endFor([top.id]),
      resolution: { type: "player_points_over", gw, element: top.id, line, rule: "points_gt_line", source: "event_live.total_points" },
    });
  }

  // GW average / highest score.
  const { average, highest } = gwAverageDistribution(bootstrap.events);
  const avgLine = chooseLine(average.mu);
  const pAvg = probOverLine(average.mu, average.sd, avgLine);
  markets.push({
    ...base,
    id: `gw${gw}:gw_avg:${avgLine}`,
    kind: "gw_average_over",
    question: `${gwLabel}: average over ${avgLine}?`,
    subjects: [],
    line: avgLine,
    fairProb: pAvg,
    initialPriceBps: toBps(pAvg),
    resolution: { type: "event_field_over", gw, field: "average_entry_score", line: avgLine, rule: "value_gt_line", source: "bootstrap.events" },
  });
  const hiLine = chooseLine(highest.mu);
  const pHi = probOverLine(highest.mu, highest.sd, hiLine);
  markets.push({
    ...base,
    id: `gw${gw}:gw_highest:${hiLine}`,
    kind: "gw_highest_over",
    question: `${gwLabel}: top score over ${hiLine}?`,
    subjects: [],
    line: hiLine,
    fairProb: pHi,
    initialPriceBps: toBps(pHi),
    resolution: { type: "event_field_over", gw, field: "highest_score", line: hiLine, rule: "value_gt_line", source: "bootstrap.events" },
  });

  return markets;
}

export function findEvent(bootstrap: Pick<Bootstrap, "events">, gw: number): FplEvent | undefined {
  return bootstrap.events.find((e) => e.id === gw);
}
