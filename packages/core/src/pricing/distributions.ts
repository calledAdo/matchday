import type { ElementHistoryRow, EntryPick, FplEvent } from "../fpl/types";

export interface Dist {
  mu: number;
  sd: number;
}

/** Position codes follow FPL element_type: 1=GK 2=DEF 3=MID 4=FWD. */
export type Position = 1 | 2 | 3 | 4;

export const SD_PRIOR: Record<Position, number> = { 1: 2.5, 2: 3.0, 3: 3.3, 4: 3.6 };
/** Rough per-appearance mean points by position, used only when no expected points are given. */
export const MEAN_PRIOR: Record<Position, number> = { 1: 3.5, 2: 3.5, 3: 3.8, 4: 4.0 };
export const SHRINK_K = 5;
export const PLAYER_SD_FLOOR = 1.5;

/** Sum rows by round: a double gameweek has two rows with the same `round`. Returns games played only. */
export function pointsPerPlayedRound(history: Pick<ElementHistoryRow, "round" | "total_points" | "minutes">[]): number[] {
  const byRound = new Map<number, { points: number; minutes: number }>();
  for (const row of history) {
    const cur = byRound.get(row.round) ?? { points: 0, minutes: 0 };
    cur.points += row.total_points;
    cur.minutes += row.minutes;
    byRound.set(row.round, cur);
  }
  return [...byRound.values()].filter((r) => r.minutes > 0).map((r) => r.points);
}

/**
 * Distribution of a player's points for one GW.
 * mean = `ep` (FPL expected points) when given, else the historical mean shrunk to a position prior.
 * sd = historical sd over games played, shrunk toward the position prior with weight k=5, floored at 1.5.
 */
export function playerDistribution(
  history: ElementHistoryRow[],
  ep: number | null | undefined,
  position: Position,
): Dist {
  const pts = pointsPerPlayedRound(history);
  const n = pts.length;
  const k = SHRINK_K;

  const histMean = n > 0 ? pts.reduce((a, b) => a + b, 0) / n : 0;
  const mu = ep != null && Number.isFinite(ep) ? ep : (n * histMean + k * MEAN_PRIOR[position]) / (n + k);

  let histSd = SD_PRIOR[position];
  if (n >= 2) {
    const variance = pts.reduce((a, b) => a + (b - histMean) ** 2, 0) / (n - 1);
    histSd = Math.sqrt(variance);
  }
  const effN = n >= 2 ? n : 0;
  const sd = (effN * histSd + k * SD_PRIOR[position]) / (effN + k);
  return { mu, sd: Math.max(PLAYER_SD_FLOOR, sd) };
}

/**
 * Manager total ~ Normal. mu = sum(multiplier * mu_i) over picks with multiplier > 0
 * (captain 2, triple captain 3, bench 0 unless bench boost: FPL already encodes this in `multiplier`).
 * sd = sqrt(sum(multiplier^2 * sd_i^2)).
 * ASSUMPTION: player scores are independent. In reality they are positively correlated
 * (shared fixtures, same-team assists/clean sheets), so the true sd is somewhat larger.
 * Picks whose player has no distribution use `fallback` (if given) else are skipped.
 */
export function managerDistribution(
  picks: Pick<EntryPick, "element" | "multiplier">[],
  playerDists: ReadonlyMap<number, Dist> | Record<number, Dist>,
  fallback?: Dist,
): Dist {
  const lookup = (id: number): Dist | undefined =>
    playerDists instanceof Map ? playerDists.get(id) : (playerDists as Record<number, Dist>)[id];
  let mu = 0;
  let variance = 0;
  for (const p of picks) {
    if (p.multiplier <= 0) continue;
    const d = lookup(p.element) ?? fallback;
    if (!d) continue;
    mu += p.multiplier * d.mu;
    variance += p.multiplier ** 2 * d.sd ** 2;
  }
  return { mu, sd: Math.sqrt(variance) };
}

export const MATCHUP_SD_FLOOR = 1.0;

/**
 * Distribution of D = (A's score) - (B's score) using DIFFERENTIAL exposure:
 * D = sum_i (mA_i - mB_i) * X_i over the union of both active XIs (multiplier 0 if not owned/benched).
 * Players owned identically by both cancel out entirely; a shared captain only leaves the
 * multiplier difference. Independence of players is assumed, as in managerDistribution.
 * sd is floored at 1.0 so identical teams still give a finite price (toBps clamps it).
 * Transfer-hit costs are NOT included here; subtract (costA - costB) from mu.
 */
export function matchupDistribution(
  picksA: Pick<EntryPick, "element" | "multiplier">[],
  picksB: Pick<EntryPick, "element" | "multiplier">[],
  playerDists: ReadonlyMap<number, Dist> | Record<number, Dist>,
  fallback?: Dist,
): Dist {
  const lookup = (id: number): Dist | undefined =>
    playerDists instanceof Map ? playerDists.get(id) : (playerDists as Record<number, Dist>)[id];
  const coef = new Map<number, number>();
  for (const p of picksA) if (p.multiplier > 0) coef.set(p.element, (coef.get(p.element) ?? 0) + p.multiplier);
  for (const p of picksB) if (p.multiplier > 0) coef.set(p.element, (coef.get(p.element) ?? 0) - p.multiplier);
  let mu = 0;
  let variance = 0;
  for (const [id, c] of coef) {
    if (c === 0) continue;
    const d = lookup(id) ?? fallback;
    if (!d) continue;
    mu += c * d.mu;
    variance += c * c * d.sd * d.sd;
  }
  return { mu, sd: Math.max(MATCHUP_SD_FLOOR, Math.sqrt(variance)) };
}

export const AVERAGE_SD_FLOOR = 8;
export const HIGHEST_SD_FLOOR = 10;

function meanSd(xs: number[], floor: number): Dist {
  if (xs.length === 0) return { mu: 0, sd: floor };
  const mu = xs.reduce((a, b) => a + b, 0) / xs.length;
  const sd = xs.length > 1 ? Math.sqrt(xs.reduce((a, b) => a + (b - mu) ** 2, 0) / (xs.length - 1)) : 0;
  return { mu, sd: Math.max(floor, sd) };
}

/** Mean/sd of the GW average score and of the GW highest score over finished GWs. */
export function gwAverageDistribution(
  events: Pick<FplEvent, "finished" | "average_entry_score" | "highest_score">[],
): { average: Dist; highest: Dist } {
  const done = events.filter((e) => e.finished && e.average_entry_score > 0);
  return {
    average: meanSd(done.map((e) => e.average_entry_score), AVERAGE_SD_FLOOR),
    highest: meanSd(
      done.map((e) => e.highest_score).filter((x): x is number => typeof x === "number" && x > 0),
      HIGHEST_SD_FLOOR,
    ),
  };
}
