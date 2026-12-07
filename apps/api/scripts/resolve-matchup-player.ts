import { getBootstrap } from '@matchday/fpl/index';

async function main() {
  const [name, club] = process.argv.slice(2);
  const bootstrap = await getBootstrap();
  const matches = bootstrap.elements.filter(player => player.web_name === name &&
    (!club || bootstrap.teams.some(team => team.id === player.team && team.short_name === club)));
  if (matches.length !== 1) throw new Error(`Expected one ${name}. Supply a web name and optional club short name.`);
  console.log(matches[0].id);
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
