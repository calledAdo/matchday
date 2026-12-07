import type { Bootstrap, Fixture } from "../fpl/types";
import { buildQuestion, cleanName } from "../markets/question";
import { endTsForElements } from "../markets/timing";
import { FORMAT_MAX, SWATCHES, type MatchupSubmission } from "./types";

export function isSubmission(value: unknown): value is MatchupSubmission {
  if (!value || typeof value !== 'object') return false;
  const row = value as Partial<MatchupSubmission>;
  return Number.isInteger(row.gw) && Number(row.gw) > 0 && Number(row.gw) <= 38 && typeof row.curatorId === 'string' &&
    typeof row.format === 'string' && Object.hasOwn(FORMAT_MAX, row.format) && (row.title === undefined || typeof row.title === 'string') &&
    [row.a, row.b].every(team => team && typeof team.name === 'string' && Array.isArray(team.players) && team.players.every(Number.isInteger));
}

export function specId(row: MatchupSubmission, taken: Set<string>) {
  const prefix = `gw${row.gw}:cm:${row.curatorId}:`;
  const base = `${row.a.name}-vs-${row.b.name}`.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  for (let count = 1; ; count++) {
    const suffix = count === 1 ? '' : `-${count}`;
    const id = prefix + base.slice(0,40-suffix.length).replace(/-$/,'') + suffix;
    if (!taken.has(id)) return id;
  }
}

export function validate(row: MatchupSubmission, bootstrap: Bootstrap, fixtures: Fixture[], count: number, now = Date.now()) {
  const errors: string[] = [];
  const elements = new Map(bootstrap.elements.map(element => [element.id,element]));
  const clubs = new Set<number>();
  const relevant = fixtures.filter(fixture => fixture.event === row.gw && fixture.kickoff_time);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.curatorId)) errors.push('Invalid curator ID.');
  if (count >= 5) errors.push('Curators can publish five matchups per gameweek.');
  for (const team of [row.a,row.b]) {
    if (!cleanName(team.name) || team.name !== cleanName(team.name) || [...team.name].length > 24) errors.push('Team names must contain 1–24 characters without extra whitespace.');
    if (![team.color,team.away].every(hex => SWATCHES.some(swatch => swatch.hex === hex))) errors.push('Choose home and away colours from the swatches.');
    if (team.players.length < 1 || team.players.length > FORMAT_MAX[row.format]) errors.push(`Choose 1–${FORMAT_MAX[row.format]} players per side.`);
    if (new Set(team.players).size !== team.players.length) errors.push('Remove duplicate players.');
    if (team.captain !== undefined && !team.players.includes(team.captain)) errors.push('Captain must be on the team.');
    const positions = [0,0,0,0,0];
    for (const id of team.players) {
      const player = elements.get(id);
      if (!player) { errors.push(`Unknown player ${id}.`); continue; }
      positions[player.element_type]++;
      clubs.add(player.team);
      if (!relevant.some(fixture => [fixture.team_h,fixture.team_a].includes(player.team))) errors.push(`${player.web_name} has no scheduled fixture.`);
    }
    const [,keepers,defenders,mids,forwards] = positions;
    if (row.format === 'xi' && (team.players.length !== 11 || keepers !== 1 || defenders < 3 || defenders > 5 || mids < 2 || mids > 5 || forwards < 1 || forwards > 3)) errors.push('Choose an XI in a valid FPL formation.');
  }
  if (row.a.name.toLowerCase() === row.b.name.toLowerCase()) errors.push('Use distinct team names.');
  if (row.a.captain === row.b.captain && [...row.a.players].sort().join() === [...row.b.players].sort().join()) errors.push('The two squads are identical.');
  const kickoffs = relevant.filter(fixture => clubs.has(fixture.team_h) || clubs.has(fixture.team_a)).map(fixture => Date.parse(fixture.kickoff_time!));
  const close = Math.min(...kickoffs) - 90*60_000;
  if (now >= close) errors.push('Publishing closed 90 minutes before kickoff.');
  const closesAt = Number.isFinite(close) ? new Date(close).toISOString() : null;
  const endTs = endTsForElements([...row.a.players,...row.b.players],new Map(bootstrap.elements.map(element => [element.id,element.team])),relevant);
  return {errors, closesAt, endTs, question: buildQuestion(`GW${row.gw}: {0} vs {1}`, [row.a.name,row.b.name])};
}
