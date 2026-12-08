"use client";
import { ShareButton } from "../sharing/share-button";
import {useEntry} from '../shell/providers';
import {useState} from 'react';
import {useSearchParams} from 'next/navigation';
import {Builder} from '../builder/builder';
import {usePoll} from '../shell/hooks';
import type {Submission} from '@matchday/core/curators/types';
import Link from "next/link";
import { useCentre } from "../shell/context";
import { Contest } from "../markets/contest";
import type { MarketItem } from "@matchday/core/app/types";

export function Feed({view="home",id}:{view?:string;id?:string}) {
  const {gw,search,markets,following,follow,curators,loading,marketError,ownerProfile} = useCentre();
  const curated = markets.filter(item=>item.kind==="curator_matchup");
  const followed = curated.filter(item=>following.includes(item.matchup?.curatorId??""));
  const [shape,setShape]=useState('All matchups');
  const [sort,setSort]=useState('Trending');
  const {entryId} = useEntry();
  const picks = usePoll<{picks: {element:number}[] | null}>(entryId && shape==='Your captain' ? `/api/fpl/entry/${entryId}/picks/${gw}` : null);
  const squad = new Set(picks.data?.picks?.map(pick=>pick.element));
  const own=Boolean(id && ownerProfile?.id===id);
  const tab=useSearchParams().get('tab');
  const mine=usePoll<{submissions:Submission[]}>(own&&tab==='mine'?`/api/matchups?gw=${gw}`:null);
  function table(title:string,items:MarketItem[],empty="No matchups here yet.") {if(marketError&&!items.length)return null;return <section className="section"><div className="section-head"><h2>{title}</h2></div>{items.length?<div className="cards">{items.map(item=><Contest key={item.specId} market={item} card/>)}</div>:<div className="empty"><p>{loading?"Loading matchups…":empty}</p></div>}</section>;}
  if(view==="following")return <><h1>Following</h1>{table("From curators you follow",followed,"Your feed starts with a follow.")}<Link className="text-button" href="/curators">Discover curators →</Link></>;
  if(view==="curators"||id){const people=curators.filter(person=>!id||person.id===id);return <><h1>{id?people[0]?.name??"Curator profile":"Discover curators"}</h1>{!id&&!ownerProfile&&<Link className="btn primary" href="/curators/new">Become a curator</Link>}<div className="cards section">{people.map(person=><article className={id?"profile-banner panel p-5":"curator-card panel p-4"} key={person.id}><span className="avatar" style={{background:person.avatar}}>{person.initials}</span><h2><Link href={`/c/${person.id}`}>{person.name}</Link></h2><p>{person.bio}</p><small className="muted">{curated.filter(item=>item.matchup?.curatorId===person.id).length} matchups · GW{gw}</small><button className="btn" aria-pressed={following.includes(person.id)} onClick={()=>follow(person.id)}>{following.includes(person.id)?"Following":"Follow"}</button><ShareButton kind="curator" id={person.id} title={person.name}/></article>)}</div>{!people.length&&<p className="muted">Curator profiles are unavailable.</p>}{id&&<><nav className="row wrap" aria-label="Profile tabs"><Link className="btn" href={`/c/${id}`}>Matchups</Link>{own&&<><Link className="btn" href={`/c/${id}?tab=create`}>Create</Link><Link className="btn" href={`/c/${id}?tab=mine`}>My matchups</Link></>}</nav>{own&&tab==='create'?<Builder key={id} curatorId={id}/>:own&&tab==='mine'?<section><h2>My matchups</h2>{mine.data?.submissions.filter(item=>item.curatorId===id).map(item=>{const market=markets.find(m=>m.specId===item.id);return <div className="market-row" key={item.id}><strong>{item.a.name} vs {item.b.name}</strong><small>{item.format}</small><span className="chip">{item.status==='created'?'live':item.status}</span>{item.status==='created'&&<Link href={`/m/${encodeURIComponent(item.id)}`}>{market?.live?.priceYes!=null?`${(market.live.priceYes*100).toFixed(1)}¢ · `:''}View market →</Link>}</div>;})}{mine.data&&!mine.data.submissions.some(item=>item.curatorId===id)&&<p>No submissions this gameweek.</p>}</section>:table('Matchups',markets.filter(item=>(item.matchup?.curatorId??'matchday')===id).sort((left,right)=>Number(!!(left.resolved||left.live?.resolved))-Number(!!(right.resolved||right.live?.resolved))))}</>}</>;}
  const featured = curated.filter(item => !item.resolved && !item.live?.resolved && (item.live?.endTs ?? item.endTs) * 1000 > Date.now())
    .sort((left,right) => (right.volume ?? 0) - (left.volume ?? 0) || Date.parse(right.createdAt) - Date.parse(left.createdAt))[0];
  const shapes=['All matchups',...(entryId?['Your captain']:[]),'Following'];
  const items=markets.filter(item=>{
    const ids = item.matchup ? [...item.matchup.a.players,...item.matchup.b.players] : item.subjects.map(subject=>subject.id);
    if(shape==='Your captain' && entryId && !ids.some(player=>squad.has(player)))return false;
    if(shape==='Following' && !following.includes(item.matchup?.curatorId??'matchday'))return false;
    const by=curators.find(person=>person.id===(item.matchup?.curatorId??'matchday'))?.name??'Matchday';
    return [item.question,by,item.matchup?.title,...item.subjects.map(subject=>subject.name)].join(' ').toLowerCase().includes(search.trim().toLowerCase());
  }).sort((left,right)=>(sort==='Trending'?(right.volume??0)-(left.volume??0):sort==='Closing soon'?left.endTs-right.endTs:0)||Date.parse(right.createdAt)-Date.parse(left.createdAt));
  return <><div className="page-heading"><div><h1>Gameweek {gw}</h1></div></div>
    {shape==='All matchups' && featured && <Contest market={featured} hero/>}
    {!following.length && shape==='All matchups' && <p className="follow-hint muted">Follow curators to see their matchups here. <Link href="/curators">Discover curators →</Link></p>}
    <div className="row wrap market-filters">{shapes.map(option=><button className="btn outline" aria-pressed={shape===option} key={option} onClick={()=>setShape(option)}>{option}</button>)}<select aria-label="Sort markets" className="panel p-2" value={sort} onChange={event=>setSort(event.target.value)}>{['Trending','Closing soon','Newest'].map(option=><option key={option}>{option}</option>)}</select></div>{table(search?`Results for “${search}”`:'Markets',items,shape==='Your captain' && !picks.data?.picks ? (picks.loading?'Loading your squad…':'Your squad is unavailable for this gameweek.') : 'No matching matchups.')}</>;
}
