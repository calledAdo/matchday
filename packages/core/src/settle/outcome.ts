// Pure outcome computation for every resolution kind. Ties: "A beats B" and "over line" rules are strict.
import { parseLine, parseSubjects } from "../app/market-meta";
import type { RegistryEntry } from "../markets/registry-types";
import type { Resolution } from "../markets/types";

/** The registry does not store `resolution`; rebuild it from kind + specId + question (same data the spec was made from). */
export function resolutionFromEntry(e: Pick<RegistryEntry, "specId" | "kind" | "question"> & { matchup?: RegistryEntry["matchup"] }, gw: number): Resolution {
  const s = parseSubjects(e.specId);
  const line = parseLine(e.question) ?? Number(e.specId.split(":").pop());
  const NET = "entry_history.points - entry_history.event_transfers_cost" as const;
  switch (e.kind) {
    case "captain_clash":
      return { type: "player_points_compare", gw, a: s.players[0], b: s.players[1], rule: "a_gt_b_strict", source: "event_live.total_points" };
    case "player_over":
      return { type: "player_points_over", gw, element: s.players[0], line, rule: "points_gt_line", source: "event_live.total_points" };
    case "gw_average_over":
      return { type: "event_field_over", gw, field: "average_entry_score", line, rule: "value_gt_line", source: "bootstrap.events" };
    case "gw_highest_over":
      return { type: "event_field_over", gw, field: "highest_score", line, rule: "value_gt_line", source: "bootstrap.events" };
    case "league_matchup":
      return { type: "entry_points_compare", gw, a: s.entries[0], b: s.entries[1], rule: "a_net_gt_b_net", source: NET };
    case "curator_matchup": {
      if (!e.matchup) throw new Error(`curator_matchup entry ${e.specId} has no matchup meta`);
      const side = (t: { players: number[]; captain?: number }) => ({ players: [...t.players], ...(t.captain !== undefined ? { captain: t.captain } : {}) });
      return { type: "players_sum_compare", gw, a: side(e.matchup.a), b: side(e.matchup.b), rule: "a_sum_gt_b_sum_strict", source: "event_live.total_points" };
    }
    case "manager_over":
      return { type: "entry_points_over", gw, entry: s.entries[0], line, rule: "net_points_gt_line", source: NET };
  }
}

/** Values the outcome is computed from (also what gets snapshotted). */
export interface OutcomeData {
  /** element id -> total_points for the GW (event live; double gameweeks are already summed by FPL) */
  playerPoints: Record<number, number>;
  eventFields: { average_entry_score: number | null; highest_score: number | null };
  /** entry id -> { points, transferCost } for the GW (entry history row) */
  entries: Record<number, { points: number; transferCost: number }>;
}

export interface Outcome {
  side: "yes" | "no";
  /** the exact numbers used, for the proposal's evidence */
  evidence: Record<string, number | string>;
}

const need = <T>(v: T | undefined | null, what: string): T => {
  if (v === undefined || v === null) throw new Error(`missing data: ${what}`);
  return v;
};
const net = (d: OutcomeData, entry: number) => {
  const r = need(d.entries[entry], `entry ${entry} history`);
  return { net: r.points - r.transferCost, points: r.points, cost: r.transferCost };
};

/** Sum of the side's players' GW points, captain counted twice. A missing player row is an error (not a silent 0). */
function sideTotal(side: { players: number[]; captain?: number }, d: OutcomeData): { total: number; points: Record<number, number> } {
  const points: Record<number, number> = {};
  let total = 0;
  for (const id of side.players) {
    const p = need(d.playerPoints[id], `player ${id} points`);
    points[id] = p;
    total += id === side.captain ? 2 * p : p;
  }
  return { total, points };
}

export function computeOutcome(r: Resolution, d: OutcomeData): Outcome {
  switch (r.type) {
    case "player_points_compare": {
      const a = need(d.playerPoints[r.a], `player ${r.a} points`);
      const b = need(d.playerPoints[r.b], `player ${r.b} points`);
      return { side: a > b ? "yes" : "no", evidence: { [`player_${r.a}_points`]: a, [`player_${r.b}_points`]: b, rule: "a > b strictly, tie is NO" } };
    }
    case "player_points_over": {
      const p = need(d.playerPoints[r.element], `player ${r.element} points`);
      return { side: p > r.line ? "yes" : "no", evidence: { [`player_${r.element}_points`]: p, line: r.line } };
    }
    case "players_sum_compare": {
      const a = sideTotal(r.a, d);
      const b = sideTotal(r.b, d);
      const evidence: Record<string, number | string> = { team_a_total: a.total, team_b_total: b.total };
      for (const [id, pts] of Object.entries(a.points)) evidence[`a_player_${id}`] = pts;
      for (const [id, pts] of Object.entries(b.points)) evidence[`b_player_${id}`] = pts;
      evidence.rule = "team A total > team B total strictly (captain x2), tie is NO";
      return { side: a.total > b.total ? "yes" : "no", evidence };
    }
    case "event_field_over": {
      const v = need(d.eventFields[r.field], r.field);
      return { side: v > r.line ? "yes" : "no", evidence: { [r.field]: v, line: r.line } };
    }
    case "entry_points_compare": {
      const a = net(d, r.a);
      const b = net(d, r.b);
      return { side: a.net > b.net ? "yes" : "no", evidence: { [`entry_${r.a}_net`]: a.net, [`entry_${r.a}_points`]: a.points, [`entry_${r.a}_hits`]: a.cost, [`entry_${r.b}_net`]: b.net, [`entry_${r.b}_points`]: b.points, [`entry_${r.b}_hits`]: b.cost, rule: "a net > b net strictly, tie is NO" } };
    }
    case "entry_points_over": {
      const a = net(d, r.entry);
      return { side: a.net > r.line ? "yes" : "no", evidence: { [`entry_${r.entry}_net`]: a.net, [`entry_${r.entry}_points`]: a.points, [`entry_${r.entry}_hits`]: a.cost, line: r.line } };
    }
  }
}

/** Which data a resolution needs (so only that is fetched and snapshotted). */
export function dataNeeds(r: Resolution): { players: number[]; entries: number[]; event: boolean } {
  switch (r.type) {
    case "player_points_compare": return { players: [r.a, r.b], entries: [], event: false };
    case "player_points_over": return { players: [r.element], entries: [], event: false };
    case "event_field_over": return { players: [], entries: [], event: true };
    case "entry_points_compare": return { players: [], entries: [r.a, r.b], event: false };
    case "entry_points_over": return { players: [], entries: [r.entry], event: false };
    case "players_sum_compare": return { players: [...new Set([...r.a.players, ...r.b.players])], entries: [], event: false };
  }
}
