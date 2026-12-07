import { clubColors } from '@matchday/core/curators/club-colors';
import { getBootstrap,getFixtures } from '@matchday/fpl/index';

export async function playersForWeek(gw:number) {
  const [bootstrap, fixtures] = await Promise.all([getBootstrap(),getFixtures(gw)]);
  const teams = new Map(bootstrap.teams.map(team => [team.id, team]));
  const event = bootstrap.events.find(event => event.id === gw);
  const players = bootstrap.elements.map(player => {
    const team = teams.get(player.team);
    const team_short = team?.short_name ?? '';
    const games = fixtures.filter(game => game.team_h === player.team || game.team_a === player.team);
    const schedule = games.flatMap(game => {
      const home = game.team_h === player.team;
      const opp = teams.get(home ? game.team_a : game.team_h)?.short_name ?? '';
      return game.kickoff_time ? [{home, opp, kickoff: game.kickoff_time}] : [];
    }).sort((left,right) => left.kickoff.localeCompare(right.kickoff));
    const kickoff = schedule[0]?.kickoff ?? null;
    const estimate = event?.is_next ? player.ep_next : event?.is_current ? player.ep_this : null;
    const details = {first_name:String(player.first_name ?? ''),second_name:String(player.second_name ?? ''),team_name:team?.name ?? '',
      ep:estimate?.trim() && Number.isFinite(Number(estimate)) ? Number(estimate) : null,
      fixture:schedule[0] ?? null,...(games.length > 1 ? {fixtures:schedule} : {})};
    return {...details,id:player.id,web_name:player.web_name,team_short, team_colors:clubColors[team_short] ?? ['#FFFFFF','#000000'],position:['','GK','DEF','MID','FWD'][player.element_type],price:player.now_cost/10,selected_by:Number(player.selected_by_percent),form:Number(player.form ?? 0),has_fixture:games.length>0,kickoff};
  });
  return {gw,players};
}
