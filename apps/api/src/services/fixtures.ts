import { getBootstrap, getFixtures } from "@matchday/fpl/index";

export async function weekFixtures(gw: number) {
  if (!Number.isInteger(gw) || gw < 1 || gw > 38) return [];
  const [bootstrap, fixtures] = await Promise.all([getBootstrap(), getFixtures(gw)]);
  const names = new Map(bootstrap.teams.map(team => [team.id, team.short_name]));
  return fixtures.map(game => ({
    id: game.id, home: names.get(game.team_h), away: names.get(game.team_a),
    kickoff: game.kickoff_time, homeScore: game.team_h_score, awayScore: game.team_a_score,
    status: game.finished || game.finished_provisional ? "FT" : game.started ? (Number(game.minutes) > 0 ? `${game.minutes}′` : "LIVE") : "",
  }));
}
