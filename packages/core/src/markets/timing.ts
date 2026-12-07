import { FIXTURE_DURATION_MS } from "../fpl/helpers";
import type { EntryPick, Fixture } from "../fpl/types";

const unix = (ms: number) => Math.floor(ms / 1000);

/** Last kickoff + 115 min (unix s) among fixtures involving any of `teams`; null if none. */
export function endTsForTeams(teams: ReadonlySet<number | undefined>, fixtures: Fixture[]): number | null {
  let last = -Infinity;
  for (const f of fixtures) {
    if (!f.kickoff_time || !(teams.has(f.team_h) || teams.has(f.team_a))) continue;
    last = Math.max(last, Date.parse(f.kickoff_time));
  }
  return Number.isFinite(last) ? unix(last + FIXTURE_DURATION_MS) : null;
}

/** Same, for the teams of the given player elements. */
export function endTsForElements(elements: number[], elementTeam: ReadonlyMap<number, number>, fixtures: Fixture[]): number | null {
  return endTsForTeams(new Set(elements.map((e) => elementTeam.get(e))), fixtures);
}

/** Active XI (multiplier > 0) of a manager. */
export function endTsForPicks(picks: EntryPick[], elementTeam: ReadonlyMap<number, number>, fixtures: Fixture[]): number | null {
  return endTsForElements(picks.filter((p) => p.multiplier > 0).map((p) => p.element), elementTeam, fixtures);
}
