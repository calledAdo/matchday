const replacements: Record<string,string> = {ø:'o',ß:'ss',æ:'ae',œ:'oe',ł:'l',đ:'d',ı:'i'};

export function fold(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
    .replace(/[øßæœłđı]/g, letter => replacements[letter]).replace(/[.'’]/g,'').replace(/-/g,' ');
}

interface Searchable {
  web_name:string; first_name:string; second_name:string; team_short:string; team_name:string;
  selected_by:number; price:number; form:number; ep:number|null;
}
export type Sort = 'selected_by'|'price'|'form'|'ep';

export function searchPlayers<Player extends Searchable>(players:Player[], query:string, sort:Sort='selected_by') {
  const text = fold(query).trim();
  if (!text) return [...players].sort((left,right)=>(right[sort] ?? -Infinity)-(left[sort] ?? -Infinity));
  const tokens = text.split(/\s+/);
  return players.flatMap(player => {
    const web = fold(player.web_name);
    const names = fold(`${player.first_name} ${player.second_name}`).split(/\s+/);
    const words = [...names,...fold(`${player.web_name} ${player.team_short} ${player.team_name}`).split(/\s+/)];
    if (!tokens.every(token => words.some(word => word.startsWith(token)))) return [];
    const rank = web===text ? 0 : web.startsWith(text) ? 1 : tokens.some(token=>names.some(name=>name.startsWith(token))) ? 2 : 3;
    return [{player,rank}];
  }).sort((left,right)=>left.rank-right.rank || right.player.selected_by-left.player.selected_by).map(result=>result.player);
}
