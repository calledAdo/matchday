"use client";
import { useState } from "react";
import { usePoll } from "../shell/hooks";
import { useCentre } from "../shell/context";
import { Jersey } from "./contest";
import type { MarketItem } from "@matchday/core/app/types";
import type { EventLive } from "@matchday/fpl/types";

export function Teamsheet({market}:{market:MarketItem}) {
  const {players}=useCentre();
  const live=usePoll<EventLive>(`/api/fpl/live/${market.gw}`).data;
  const [pitch,setPitch]=useState(true);
  const meta=market.matchup;
  const teams=meta?[meta.a,meta.b]:market.subjects.map(subject=>({name:subject.name,players:[subject.id],captain:undefined}));
  function points(id:number){return live?.elements.find(element=>element.id===id)?.stats.total_points??market.subjects.find(subject=>subject.id===id)?.points;}
  return <section className="section"><div className="pitch-toolbar"><h2>The teamsheet</h2><div className="tabs-pill">{[true,false].map(mode=><button key={String(mode)} className={mode===pitch?"active":""} aria-pressed={mode===pitch} onClick={()=>setPitch(mode)}>{mode?"Pitch":"List"}</button>)}</div></div><div className="pitches">{teams.map((team,index)=><div className="pitch-panel" key={index}><h3 className="pitch-label">{team.name}</h3><div className={pitch?"pitch":"panel"}>{["GK","DEF","MID","FWD","Unknown"].map(position=><div key={position} className={pitch?"pitch-row":""}>{team.players.filter(id=>(players.find(item=>item.id===id)?.position??"Unknown")===position).map(id=>{const player=players.find(item=>item.id===id);const name=player?.web_name??market.subjects.find(subject=>subject.id===id)?.name??`Player ${id}`;const shared=!!meta&&teams[1-index].players.includes(id)&&(team.captain===id)===(teams[1-index].captain===id);return <div className={pitch?"pitch-player":"market-row"} key={id}>{pitch&&<Jersey player={player} name={name} captain={team.captain===id} cancelled={shared}/>}<strong className="name">{name}{team.captain===id?" ©":""}</strong><small className="pts">{(points(id)??0)*(team.captain===id?2:1)} pts{shared?" · cancels":""}</small></div>;})}</div>)}</div></div>)}</div></section>;
}
