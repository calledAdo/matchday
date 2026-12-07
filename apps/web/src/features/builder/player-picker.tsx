import { useRef, useState } from 'react';
import './picker.css';
import { FORMAT_MAX, type CuratedTeam, type MatchupFormat } from '@matchday/core/curators/types';
import { searchPlayers, type Sort } from '@matchday/core/ui/search';
import type { Player } from '../shell/context';
import { Jersey } from '../markets/contest';

interface Row extends Player {
  first_name:string; second_name:string; team_name:string; selected_by:number; form:number; ep:number|null;
  fixture:{opp:string; home:boolean; kickoff:string}|null;
}
const positions = ['GK','DEF','MID','FWD'];
const time = new Intl.DateTimeFormat(undefined,{weekday:'short',hour:'2-digit',minute:'2-digit'});

export function PlayerPicker({players,team,other,otherLabel,format,formation,remaining,update}:{
  players:Player[]; team:CuratedTeam; other:CuratedTeam; otherLabel:string; format:MatchupFormat;
  formation:string; remaining:number; update:(patch:Partial<CuratedTeam>)=>void;
}) {
  const [query,setQuery] = useState('');
  const [position,setPosition] = useState('');
  const [club,setClub] = useState('');
  const [price,setPrice] = useState('');
  const [sort,setSort] = useState<Sort>('selected_by');
  const [limit,setLimit] = useState(50);
  const [active,setActive] = useState<number|null>(null);
  const [added,setAdded] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const desktop = useRef<HTMLInputElement>(null);
  const mobile = useRef<HTMLInputElement>(null);
  const rows = players as Row[];
  const picked = rows.filter(player=>team.players.includes(player.id));
  const capacity = [1,...formation.split('-').map(Number)];
  const results = searchPlayers(rows.filter(player=>(!position || position===player.position) &&
    (!club || club===player.team_short) && (!price || player.price<=Number(price))),query,sort);
  function reason(player:Row) {
    if (!player.has_fixture) return 'No fixture';
    if (team.players.length>=(format==='duel'?1:FORMAT_MAX[format])) return 'Team full';
    if (format==='xi' && picked.filter(item=>item.position===player.position).length>=capacity[positions.indexOf(player.position)]) return `${player.position} full`;
    if (player.price>remaining+1e-8) return 'Over budget';
    return '';
  }
  function open(position:string) {
    setPosition(position); setQuery(''); setClub(''); setPrice(''); setLimit(50); setAdded(false);
    if (window.matchMedia('(max-width:767px)').matches) {
      if (!dialog.current?.open) dialog.current?.showModal();
      mobile.current?.focus();
    } else desktop.current?.focus();
  }
  function remove(id:number) {
    update({players:team.players.filter(value=>value!==id),captain:team.captain===id?undefined:team.captain});
    setActive(null);
  }
  function add(player:Row) {
    if (team.players.includes(player.id) || reason(player)) return;
    update({players:[...team.players,player.id]});
    if (format==='xi') dialog.current?.close(); else setAdded(true);
  }
  function panel(sheet:boolean) {
    return <section className="picker-panel" onChange={()=>setLimit(50)}>
      <label>Search players<input ref={sheet?mobile:desktop} value={query} placeholder="Name or club" onChange={event=>setQuery(event.target.value)} onKeyDown={event=>{
        if(event.key==='Enter' && results[0]) {event.preventDefault();add(results[0]);}
        if(event.key==='Escape' && query) {event.preventDefault();setQuery('');setLimit(50);}
      }}/></label>
      <div className="picker-filters"><label>Position<select value={position} onChange={event=>setPosition(event.target.value)}><option value="">All</option>{positions.map(value=><option key={value}>{value}</option>)}</select></label>
      <label>Club<select value={club} onChange={event=>setClub(event.target.value)}><option value="">All</option>{[...new Set(rows.map(player=>player.team_short))].sort().map(value=><option key={value}>{value}</option>)}</select></label>
      <label>Max £m<input type="number" min="0" value={price} onChange={event=>setPrice(event.target.value)}/></label>
      <label>Sort<select value={sort} onChange={event=>setSort(event.target.value as Sort)}>{Object.entries({selected_by:'Most owned',price:'Price',form:'Form',ep:'Expected pts'}).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label></div>
      <div className="player-results"><div className="picker-row picker-head">{['Player','Price','Owned','Form','Fixture','Action'].map(label=><span key={label}>{label}</span>)}</div>
      {results.slice(0,limit).map(player=>{
        const selected=team.players.includes(player.id);
        const blocked=reason(player);
        const fixture=player.fixture;
        return <div key={player.id} className="picker-row"><div className="picker-name"><Jersey player={player} name={player.web_name}/><div><b>{player.web_name}</b><small>{player.position} · {player.team_short}{other.players.includes(player.id) && ` · In Team ${otherLabel}`}</small></div></div>
          <span>£{player.price.toFixed(1)}m</span><span>{player.selected_by}%</span><span>{player.form}</span><span>{fixture?`${fixture.opp} (${fixture.home?'H':'A'}) ${time.format(new Date(fixture.kickoff)).replace(',','')}`:'—'}</span>
          <button className="btn" disabled={!selected && !!blocked} onClick={()=>selected?remove(player.id):add(player)}>{selected?'Remove':blocked||'Add'}</button></div>;
      })}{!results.length && <p>{rows.length?'No matching players.':'Player list unavailable.'}</p>}
      {results.length>limit && <button className="btn" onClick={()=>setLimit(limit+50)}>Show more</button>}</div>
      {sheet && added && <button className="btn" onClick={()=>open('')}>Add another</button>}
    </section>;
  }
  return <div className="picker-layout"><div><div className="pitch">{(format==='xi'?positions:['']).map((row,index)=>{
    const group=picked.filter(player=>!row || player.position===row);
    const slots=format==='xi'?capacity[index]:(format==='duel'?1:FORMAT_MAX[format]);
    return <div className="pitch-row" key={row}>{group.map(player=><button key={player.id} className="pitch-player" onClick={()=>setActive(active===player.id?null:player.id)}><Jersey player={player} name={player.web_name} captain={team.captain===player.id}/>{player.web_name}</button>)}
      {Array.from({length:Math.max(0,slots-group.length)},(_,slot)=><button className="pitch-player empty-slot" key={slot} onClick={()=>open(row)}>+<small>{row||'Player'}</small></button>)}</div>;
  })}</div>{active!==null && picked.some(player=>player.id===active) && <div className="row"><strong>{picked.find(player=>player.id===active)?.web_name}</strong>{format!=='duel'&&<button className="btn" onClick={()=>{update({captain:active});setActive(null);}}>Captain (×2)</button>}<button className="btn" onClick={()=>remove(active)}>Remove</button></div>}</div>
    <div className="picker-desktop">{panel(false)}</div><button className="btn primary picker-launch" onClick={()=>open('')}>+ Add player</button>
    <dialog ref={dialog} className="picker-sheet" aria-label="Pick a player"><div className="dialog-header"><strong>Pick a player</strong><button className="btn" onClick={()=>dialog.current?.close()}>Close</button></div><div className="dialog-body">{panel(true)}</div></dialog>
  </div>;
}
