"use client";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { personalChip, useMarkets, useMyTeam, usePriceHistory } from "../../../features/shell/hooks";
import { useEntry } from "../../../features/shell/providers";
import { Page } from "../../../features/shell/shell";
import { Contest } from "../../../features/markets/contest";
import { Teamsheet } from "../../../features/markets/teamsheet";
import { LiquidityPanel } from '../../../features/markets/liquidity';
import { useCentre } from "../../../features/shell/context";
import { Chip, Skeleton } from "../../../features/shell/ui";
import { PriceChart } from "../../../features/markets/price-chart";
import { usePositions } from "../../../features/account/use-positions";
import { LpPositions } from "../../../features/account/lp-positions";
import { network } from "@matchday/chain/network";
import { MarketResult } from "../../../features/markets/market-result";
import { SettlementPanel } from "../../../features/markets/settlement";
import { gwOfSpec, marketLabels } from "@matchday/core/app/market-meta";

export default function MarketPage() {
  const params = useParams<{ specId: string }>();
  const specId = decodeURIComponent(params.specId);
  const sp = useSearchParams();
  const [tab,setTab]=useState<"trade"|"pool">("trade");
  const gw = gwOfSpec(specId);
  const { data, loading, refresh } = useMarkets(gw);
  useEffect(()=>{window.addEventListener("matchday-traded",refresh);return ()=>window.removeEventListener("matchday-traded",refresh);},[refresh]);
  const { entryId } = useEntry();
  const team = useMyTeam(gw);
  const m = data?.markets.find((x) => x.specId === specId) ?? null;
  const price = m?.live?.priceYes ?? null;
  const hist = usePriceHistory(specId, price,m?.createdAt,m?.initialPriceBps);
  const delta=price==null||!m?null:(price-m.initialPriceBps/10000)*100;
  const {positions,loadBalances} = usePositions();
  useEffect(() => {window.addEventListener("matchday-traded",loadBalances);return () => window.removeEventListener("matchday-traded",loadBalances);},[loadBalances]);
  const {trade,players} = useCentre();

  useEffect(() => {
    const s = sp.get("side");
    if (m && (s === "yes" || s === "no")) trade(m,s);
    // open once when arriving from a card button
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!m]);

  if (!m) {
    return (
      <Page>
        <Link href="/" className="text-sm text-muted">← Gameweek</Link>
        {loading ? <div className="mt-4 space-y-3"><Skeleton className="h-8 w-3/4" /><Skeleton className="h-24 w-full" /><Skeleton className="h-40 w-full" /></div> : <p className="mt-6 text-muted">Market not found.</p>}
      </Page>
    );
  }

  const labels = marketLabels(m.kind, m.question, m.gw,m.matchup);
  const chip = personalChip(m, team, entryId);
  const resolved = m.live?.resolved || !!m.resolved;
  const closed = resolved || (m.live?.endTs ?? m.endTs) * 1000 < Date.now();
  const duel = !!m.matchup || m.kind === "captain_clash";
  const sides = m.matchup?[m.matchup.a,m.matchup.b]:m.subjects.map(subject=>({name:subject.name,players:[subject.id],captain:undefined}));
  const back = "/";

  return (
    <Page>
      <Link href={back} className="text-sm text-muted">← Back</Link>
      <div className="mt-3 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted">
        <span>{labels.tag} · GW{m.gw}</span>
        {resolved ? <Chip tone="accent">Settled · {(m.live?.winningSide??m.resolved?.side)==="yes"?labels.yes:labels.no.replace(/ or tie$/,"")}</Chip> : closed ? <Chip tone="warn">Settling</Chip> : <Chip>Open</Chip>}
      </div>
      <Contest market={m} detail/>
      {positions.filter(position => position.marketPda === m.marketPda).map(position =>
        <section key={position.side} className="market-position"><h2>Your position</h2>
          <dl>
            <dt>Side</dt><dd>{position.sideLabel}</dd>
            <dt>Shares</dt><dd>{position.shares.toFixed(2)}</dd>
            <dt>Average cost</dt><dd>{position.averageCost === null ? '—' : `${(position.averageCost*100).toFixed(1)}¢`}</dd>
            <dt>Value</dt><dd>{position.value.toFixed(2)} {network.currency}</dd>
            <dt>P&amp;L</dt><dd>{position.pnl?.toFixed(2) ?? '—'} {network.currency}</dd>
          </dl>
          {(position.claimable || !closed) && <div className="position-actions"><button className="btn secondary" onClick={() => trade(m,position.side,"sell")}>{position.claimable ? 'Claim' : 'Sell'}</button></div>}
        </section>)}
      <LpPositions key={m.marketPda} marketId={m.marketPda} hideEmpty showActions={false}/>
      {resolved && <MarketResult key={m.marketPda} market={m}/>}
      <nav className="profile-tabs market-switch" aria-label="Market view">{(["trade","pool"] as const).map(view=><button key={view} aria-pressed={tab===view} className="btn capitalize" onClick={()=>setTab(view)}>{view}</button>)}</nav>
      {tab==="pool" ? <LiquidityPanel key={m.marketPda} market={m.marketPda} closed={closed} labels={labels}/> : <>
      <div className="stats-strip">{[["Opening price",`${(m.initialPriceBps/100).toFixed(1)}¢`],["Current price",price==null?"—":`${(price*100).toFixed(1)}¢`],["Volume",m.volume==null?"—":Number(m.volume).toFixed(2)],["Gameweek",m.gw]].map(([label,value])=><div className="stat" key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>
      {duel && <Teamsheet market={m}/>}
      <section className="section panel p-4"><h2>What decides it</h2>{duel?sides.map((side,index)=><div className="rule" key={side.name}><strong>Root for {side.name}</strong><p>{side.players.filter(id=>!sides[1-index]?.players.includes(id)||(side.captain===id&&sides[1-index]?.captain!==id)).map(id=>m.subjects.find(subject=>subject.id===id)?.name??`Player ${id}`).join(" · ")||"Shared points cancel"}</p></div>):<p>{labels.rules}</p>}</section>
      <section className="section panel p-4"><h2>Price chart</h2><PriceChart data={hist} color={m.matchup?.a.color??(m.kind==="captain_clash"?players.find(player=>player.id===m.subjects[0]?.id)?.team_colors[0]:undefined)}/><div className="row between small"><span>Start · {new Date(m.createdAt).toLocaleDateString()}</span><span>Now · {price==null?"—":`${(price*100).toFixed(1)}¢`} <strong className={delta!==null&&delta<0?"text-no":"text-yes"}>{delta==null?"":`${delta>=0?"+":""}${delta.toFixed(1)} pts`}</strong></span></div></section>
      </>}
      <SettlementPanel m={m} nowMs={Date.now()} />


      {chip && <p className="mt-4"><Chip tone="accent">{chip}</Chip></p>}

      <details className="section panel p-4">
        <summary>What decides this matchup?</summary>
        <p className="text-sm leading-relaxed">{labels.rules}</p>
        <p className="mt-2 text-xs text-muted">1 share pays $1 if you are right and $0 if not. Ends {new Date(m.endTs * 1000).toLocaleString()}.</p>
      </details>

    </Page>
  );
}
