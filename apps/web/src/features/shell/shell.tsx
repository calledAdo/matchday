"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { Curator } from "@matchday/core/curators/types";
import type { MarketItem } from "@matchday/core/app/types";
import { STATE_LABEL } from "@matchday/core/app/gw-state";
import { useEntry, useWallet } from "./providers";
import { useGwState, useMarkets, usePoll } from "./hooks";
import { HowItWorks } from "../account/onboarding";
import { AccountMenu } from "./account-menu";
import { activeNav } from "@matchday/core/ui/nav";
import { FixtureBar } from "./fixture-bar";
import { TradePanel } from "../trade/trade-panel";
import { Centre, type Player } from "./context";
import { signedHeaders } from '../curators/sign';

const icons = ["M3 10l9-7 9 7v11h-6v-7H9v7H3z","M12 21l-8-8C-3 5 7 0 12 7c5-7 15-2 8 6z","M12 4v16M4 12h16","M3 7h18v13H3zM8 7V4h8v3M3 12h18","M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9a8 8 0 0 1 16 0","M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zm5-2 6 6","M2 9l10-6 10 6H2zm2 12h16M6 11v7m6-7v7m6-7v7","M3 21h18M5 18v-7h3v7m3 0V4h3v14m3 0V8h3v10"];
export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const wallet = useWallet();
  const {team} = useEntry();
  const [week, setWeek] = useState<number | "auto">("auto");
  const marketWeek=Number(/^\/m\/gw(\d+)/i.exec(path)?.[1]) || null;
  const state = useGwState(marketWeek??week).data;
  const gw = marketWeek ?? (typeof week === "number" ? week : state?.gw ?? 14);
  const markets = useMarkets(gw);
  const players = usePoll<{players: Player[]}>(`/api/players?gw=${gw}`, 120000).data?.players ?? [];
  const address=wallet.publicKey?.toBase58() ?? '';
  const profiles=usePoll<{curators:(Curator & {owner:string})[];canCurate:boolean}>(`/api/curators?gw=${gw}&owner=${address}`,60000);
  const curators=profiles.data?.curators ?? [];
  const ownerProfile=address ? curators.find(person=>person.owner===address) : undefined;
  const createHref=ownerProfile?`/c/${ownerProfile.id}?tab=create`:'/curators/new';
  const tab=useSearchParams().get('tab');
  const [search, setSearch] = useState("");

  const [following, setFollowing] = useState<string[]>([]);
  const [ticket, setTicket] = useState<{market:MarketItem; side:"yes"|"no"; tab?:"buy"|"sell"} | null>(null);
  const [followError,setFollowError]=useState('');
  useEffect(()=>setTicket(null),[path]);
  useEffect(()=>{
    const controller=new AbortController();
    const key=`matchday.following.${address}`;
    try {setFollowing(JSON.parse(localStorage.getItem(key) ?? localStorage.getItem('matchday.following') ?? '[]'));} catch {setFollowing([]);}
    if(address) fetch(`/api/wallets/${address}/following`,{signal:controller.signal}).then(async response=>{
      if(!response.ok) return;
      const {following:ids}=await response.json();
      const legacy:string[]=JSON.parse(localStorage.getItem('matchday.following') ?? '[]');
      if(!controller.signal.aborted) {setFollowing([...new Set<string>([...ids,...legacy])]);localStorage.setItem(key,JSON.stringify(ids));}
    }).catch(()=>{});
    return ()=>controller.abort();
  },[address]);
  async function follow(id:string) {
    try {
      const remove=following.includes(id);
      const send=async(curatorId:string,remove:boolean)=>{
        const body=JSON.stringify({curatorId});
        const headers=await signedHeaders(wallet,remove?'unfollow':'follow',body);
        const response=await fetch('/api/follows',{method:remove?'DELETE':'POST',headers:{...headers,'content-type':'application/json'},body});
        if(!response.ok) throw new Error((await response.json()).error);
      };
      for(const legacy of JSON.parse(localStorage.getItem('matchday.following') ?? '[]')) if(legacy!==id) await send(legacy,false);
      await send(id,remove);
      localStorage.removeItem('matchday.following');
      const next=remove?following.filter(value=>value!==id):[...following,id];
      setFollowing(next);localStorage.setItem(`matchday.following.${address}`,JSON.stringify(next));setFollowError('');
    } catch(error) {setFollowError(error instanceof Error?error.message:'Matchday server unreachable');}
  }
  const balance = wallet.balances?.usdc.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2}) ?? "—";
  const tradePanel = ticket && <TradePanel key={`${ticket.market.specId}-${ticket.side}`} m={markets.data?.markets.find(m=>m.specId===ticket.market.specId)??ticket.market} initialSide={ticket.side} initialTab={ticket.tab} onClose={()=>setTicket(null)} onTraded={()=>{window.dispatchEvent(new Event("matchday-traded"));void markets.refresh();}}/>;
  function nav(compact:boolean) {const links=compact?[["/","Home"],["/following","Following"],[createHref,"Create"],["/me","Me"]]:[["/","Home"],["/following","Following"],["/me","Me"],...(ownerProfile?[[`/c/${ownerProfile.id}`,"My curator page"]]:[]),["/curators","Discover curators"]];
    return links.map(([href,label])=>{
    const index=["Home","Following","Create","My curator page","Me","Discover curators"].indexOf(label);
    const active = activeNav(path,ownerProfile?.id,tab,compact)===label;
    return <Link key={href} href={href} aria-label={label} aria-current={active?"page":undefined} className={`nav-item ${active?"active":""}`}><svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d={icons[index]}/></svg><span>{label}</span></Link>;
  });}
  return <Centre.Provider value={{gw,search,markets:markets.data?.markets.filter(m=>m.circle!=="league")??[],marketError:!!markets.error,loading:markets.loading,players,curators,ownerProfile,profilesReady:!!profiles.data&&!!address,refreshProfiles:profiles.refresh,canCurate:profiles.data?.canCurate??false,following,follow,trade:(market,side,tab)=>setTicket({market,side,tab})}}>
    {(markets.error || profiles.error || followError) && <div className="panel p-4" role="status">{followError || "Can’t reach Matchday, retrying…"}</div>}
    <a href="#main" className="skip-link">Skip to content</a><header className="topbar"><Link className="wordmark" href="/"><span className="brand-mark">M</span>matchday<span className="gold">.</span></Link>
    <div className="top-week"><button aria-label="Previous gameweek" disabled={gw<=1} onClick={()=>setWeek(gw-1)}>◀</button><strong><span className="week-full">GAMEWEEK</span><abbr className="week-short" title="Gameweek">GW</abbr> {gw}</strong><button aria-label="Next gameweek" disabled={gw>=38} onClick={()=>setWeek(gw+1)}>▶</button><span className="chip">{state?STATE_LABEL[state.state]:"Loading"}</span></div>
    <label className="search"><input aria-label="Search matchups" placeholder="Search players, curators, matchups…" value={search} onChange={event=>{setSearch(event.target.value);if(path!=="/")router.push("/");}}/></label><HowItWorks/><AccountMenu name={team?.name??"Your Matchday"} balance={balance}/></header>
    <FixtureBar gw={gw} markets={markets.data?.markets} deadline={state?.deadline}/>
    <div className="shell without-ticket"><aside className="left-rail"><nav>{nav(false)}</nav><div className="divider"><h2 className="rail-heading">Your touchline</h2>{curators.filter(person=>following.includes(person.id)).map(person=><Link className="followed" key={person.id} href={`/c/${person.id}`}>{person.name}</Link>)}</div></aside>
    <main id="main"><details className="touch-nav"><summary>Match centre menu</summary>{nav(false)}</details>{children}<footer className="screen-footer">Curators build the matchups. Everyone trades them.</footer></main>
    </div>
    {tradePanel}
    <nav className="bottom-nav">{nav(true)}</nav></Centre.Provider>;
}
export function Page({children}:{children:ReactNode}) {return <div>{children}</div>;}
