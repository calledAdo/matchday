"use client";
import { ShareButton } from "../sharing/share-button";
import { network } from '@matchday/chain/network';
import { usePoll } from "../shell/hooks";
import type { EventLive } from "@matchday/fpl/types";
import Link from "next/link";
import type { CSSProperties } from "react";
import type { MarketItem } from "@matchday/core/app/types";
import { formatCountdown } from "@matchday/core/app/gw-state";
import { marketLabels } from "@matchday/core/app/market-meta";
import { nearest, resolved } from "@matchday/core/ui/colors";
import { useCentre, type Player } from "../shell/context";

export function Jersey({player,name,captain=false,cancelled=false,status=""}:{player?:Player;name:string;captain?:boolean;cancelled?:boolean;status?:string}) {
  const [home,trim] = player?.position === "GK" ? ["#d7d58b","#263c2b"] : player?.team_colors ?? ["#48537f","#f4f6ff"];
  return <span className={`jersey ${cancelled?"cancelled":status}`}><svg viewBox="0 0 48 52" role="img" aria-label={`${name}${captain?", captain":""} ${status}`}><path d="M15 4 4 10 1 21l9 5 5-7v29h18V19l5 7 9-5-3-11-11-6c-2 6-16 6-18 0Z" fill={home} stroke="#ffffff55" strokeWidth="1.5"/><path d="m4 10 8 4-4 10-7-3Zm40 0-8 4 4 10 7-3Z" fill={trim}/><path d="M18 5q6 5 12 0" fill="none" stroke={trim} strokeWidth="3"/><rect x="17" y="22" width="14" height="12" rx="2" fill="#142019c9"/><text x="24" y="31" textAnchor="middle" fill="white" fontSize="7">{captain?"©":player?.position??name.slice(0,2)}</text></svg></span>;
}
export function Contest({market,hero=false,detail=false,card=false,rail}:{market:MarketItem;hero?:boolean;detail?:boolean;card?:boolean;rail?:"both"|"yes"|"no"}) {
  const {players,trade,curators} = useCentre();
  const labels = marketLabels(market.kind,market.question,market.gw,market.matchup);
  const clubs = market.subjects.map(subject=>players.find(player=>player.id===subject.id)?.team_colors[0]);
  const meta = market.matchup;
  const duel = !!meta || market.kind === "captain_clash";
  const colors = duel ? resolved(meta?.a.color??clubs[0]??"#2F6BFF",meta?.b.color??clubs[1]??"#D92B2B",meta?.b.away) : {a:clubs[0]?nearest(clubs[0]):{hex:"#D7FF3A",ink:"#0A0F05"},b:nearest("#F4F6FF"),away:false};
  const price = market.live?.priceYes ?? market.initialPriceBps / 10000;
  const href = `/m/${encodeURIComponent(market.specId)}`;
  const sides = [colors.a,colors.b];
  const teams = meta ? [meta.a,meta.b] : [labels.yes,labels.no].map((name,index)=>({name,players:market.subjects[index]?[market.subjects[index].id]:[],captain:undefined}));
  const person = curators.find(item=>item.id===(meta?.curatorId??"matchday"));
  const credit = <Link className="creator-credit" href={person?`/c/${person.id}`:"/c/matchday"}><span className="avatar" style={{background:person?.avatar}}>{person?.initials??"M"}</span>{person?.name??meta?.curatorId??"Matchday"}</Link>;
  const volume = market.volume?.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})??"—";
  const buttons = sides.map((color,index)=><button key={index} className="price-button" aria-label={`Trade ${teams[index].name}`} style={{"--team":color.hex,"--team-ink":color.ink,background:`linear-gradient(165deg,${color.hex},color-mix(in srgb,${color.hex} 87%,black))`,color:color.ink} as CSSProperties} onClick={()=>trade(market,index?"no":"yes")}><span className="outcome-label">{teams[index].name}{index===1&&duel&&<small className="block">or tie</small>}</span><span className="price">{((index?1-price:price)*100).toFixed(1)}{!rail&&<small>¢</small>}</span></button>);
  const pair = <><div className="price-pair">{buttons}</div><div className="tug"><span className="team-a"/><span className="team-b"/></div></>;
  const style = {"--side-a":colors.a.hex,"--side-b":colors.b.hex,"--a":colors.a.hex,"--b":colors.b.hex,"--share":`${price*100}%`} as CSSProperties;
  function emblem(index:number){return <span className={`emblem ${hero||detail?"large":"mini"}`} style={{background:sides[index].hex,color:sides[index].ink}}>{teams[index].name.replace(/^the\s+/i,"").split(/\s+/).map(word=>word[0]).join("").slice(0,2).toUpperCase()}</span>;}
  function strip(index:number){const ids=teams[index].players;return <div className="jersey-strip">{ids.slice(0,4).map(id=><Jersey key={id} player={players.find(player=>player.id===id)} name={market.subjects.find(subject=>subject.id===id)?.name??String(id)} captain={teams[index].captain===id}/>)}{ids.length>4&&<small>+{ids.length-4}</small>}</div>;}
  const format=(meta?.format??labels.tag).toUpperCase();
  const headline=(meta?.title||market.question).replace(/^GW\d+:\s*/,"");
  if (rail) return <>
    <Link href={href}>{headline}</Link>
    <div className="price-pair">{rail === "both" ? buttons : buttons[rail === "yes" ? 0 : 1]}</div>
  </>;
  const remainingMs = market.endTs * 1000 - Date.now();
  if(card)return <article className="match-card" style={style}><div className="row between">{credit}<div className="row"><span className="chip">{format}</span><ShareButton kind="market" id={market.specId} title={headline}/></div></div><h3><Link href={href}>{headline}</Link></h3><Link className="card-title" href={href}>{emblem(0)} {teams[0].name} <small>vs</small> {teams[1].name} {emblem(1)}</Link><div className="row between">{strip(0)}{strip(1)}</div>{pair}<div className="card-bottom"><span>{market.volume!=null?`${volume} volume`:"New"}</span><span>{market.live?.winningSide||market.resolved?`Settled · ${(market.live?.winningSide??market.resolved?.side)==='yes'?teams[0].name:teams[1].name}`:remainingMs<=0?"Closed":`Closes in ${formatCountdown(remainingMs)}`}</span></div></article>;
  if(!hero&&!detail)return <div className="market-row contest-row" style={style}>{emblem(0)}<Link href={href}><h3>{meta?.title||labels.title}</h3><small className="muted">{format} · GW{market.gw}</small></Link>{credit}{buttons}<small title="Change since opening">{market.live?`${((price-market.initialPriceBps/10000)*100).toFixed(1)} pts`:"—"}</small>{market.volume!=null?<small>{volume} vol</small>:<small/>}</div>;
  const field = <div className={detail?"scoreboard-main":"hero-field"}>{[0,1,2].map(slot=>{if(slot===1)return <LiveScore key="score" market={market} teams={teams}/>;const index=slot/2;return <div key={slot} className={detail?"scoreboard-team":"hero-team"}>{emblem(index)}<div><h3>{teams[index].name}</h3>{hero&&strip(index)}</div></div>;})}</div>;
  return <article className={detail?"scoreboard":"hero"} style={style}><div className="hero-top">{hero&&<span className="eyebrow gold">The featured matchup</span>}<span className="chip">{format} · GW{market.gw}</span></div>{(hero||detail||!duel||meta?.title)&&<h2 className="hero-story"><Link href={href}>{headline}</Link></h2>}{duel&&field}{!(detail&&(market.resolved||market.live?.resolved))&&<div className="price-zone">{pair}<div className="price-labels"><span>{market.live?.winningSide||market.resolved ? `${teams[(market.live?.winningSide??market.resolved?.side)==="yes"?0:1].name} won` : `${(price*100).toFixed(1)}% chance to win`}</span>{market.volume!=null&&<span>{volume} {network.currency} traded</span>}</div></div>}<div className="hero-bottom">{credit}<ShareButton kind="market" id={market.specId} title={headline}/>{hero&&<Link className="text-button" href={href}>View matchup →</Link>}</div></article>;
}
function LiveScore({market,teams}:{market:MarketItem;teams:{players:number[];captain?:number}[]}){
  const live=usePoll<EventLive>(`/api/fpl/live/${market.gw}`).data;
  const totals=teams.map(team=>team.players.reduce((sum,id)=>sum+(live?.elements.find(row=>row.id===id)?.stats.total_points??market.subjects.find(row=>row.id===id)?.points??0)*(team.captain===id?2:1),0));
  return <div className="score-mini">{totals[0]} <span className="muted">:</span> {totals[1]}<small>LIVE POINTS</small></div>;
}
