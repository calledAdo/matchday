"use client";
import { network } from '@matchday/chain/network';
import { PublicKey } from "@solana/web3.js";
import {usePositions,type Position} from "./use-positions";
import Link from "next/link";
import { useState } from "react";
import { Earnings } from "./earnings";
import { marketLabels } from "@matchday/core/app/market-meta";
import type { Trade } from "@matchday/core/app/positions";
import { useToast, useWallet } from "../shell/providers";

import { Chip, Skeleton, fmt } from "../shell/ui";
import { SolNeeded } from "../trade/trade-panel";
import { friendlyError } from "@matchday/core/app/errors";
import { explorerTx } from "@matchday/chain/config";
import { LpPositions } from './lp-positions';

export default function Portfolio({history}:{history:boolean}) {
  const wallet=useWallet();
  const pk=wallet.publicKey;
  const toast=useToast();
  const {positions,loading,loadBalances,balances,data,trades:indexed}=usePositions();
  const trades = [...indexed].reverse();
  const tradeTitle=(trade:Trade)=>{const market=data?.markets.find(item=>item.marketPda===trade.marketPda);if(!market)return {title:"Market",side:"shares"};const labels=marketLabels(market.kind,market.question,market.gw,market.matchup);return {title:market.matchup?.title||labels.title,side:labels[trade.side]};};
  const [claiming,setClaiming]=useState<string|null>(null);
  const [receipts,setReceipts]=useState<Record<string,{title:string;signature:string}>>({});
  async function claim(p: Position) {
    if (!wallet.client) return;
    setClaiming(p.marketPda);
    try {
      const sig = await wallet.client.send.claimWinnings(new PublicKey(p.marketPda));
      setReceipts(previous=>({...previous,[p.marketPda]:{title:p.title,signature:sig}}));
      toast({ kind: "ok", text: `Claimed ${fmt(p.shares)} ${network.currency}.`, href: explorerTx(sig) });
      void Promise.allSettled([loadBalances(), wallet.refresh()]);
    } catch (e) {
      toast({ kind: "err", text: friendlyError(e) });
    } finally {
      setClaiming(null);
    }
  }

  const open = positions.filter((p) => !p.settled);
  const settled = positions.filter((p) => p.settled);
  const [pool,setPool]=useState<number|null>(null);
  const [fees,setFees]=useState<number|null>(null);
  const winnings=settled.reduce((sum,row)=>sum+(row.claimable?row.shares:0),0);
  const total = positions.reduce((a, p) => a + p.value, 0);

  return (
    <>
      {!history&&<>
      {wallet.status === "needs_sol" && <SolNeeded address={pk?.toBase58() ?? ""} />}
      <section className="mt-5 grid grid-cols-2 gap-3">
        <Stat label="Cash" value={wallet.balances ? fmt(wallet.balances.usdc, 2) : "--"} unit={network.currency} />
        <Stat label="Positions value" value={loading?"—":fmt(total, 2)} unit={network.currency} />
        <Stat label="Pool value" value={pool===null?"—":fmt(pool)} unit={network.currency}/>
        <Stat label="Claimable (winnings + fees)" value={loading||fees===null?"—":fmt(winnings+fees)} unit={network.currency}/>
      </section>

      {pk&&<Earnings key={String(pk)} onFees={setFees} address={String(pk)} markets={data?.markets??[]}/>}
      <h2 className="display mt-8 text-lg">Positions</h2>

      {Object.entries(receipts).filter(([market])=>!positions.some(row=>row.marketPda===market&&row.claimable)).map(([market,receipt])=><p key={market}>{receipt.title} · <a href={explorerTx(receipt.signature)}>Claimed ✓</a></p>)}
      {loading || !balances ? (
        <div className="mt-3 space-y-3"><Skeleton className="h-24 w-full" /><Skeleton className="h-24 w-full" /></div>
      ) : positions.length === 0 ? (
        <div className="mt-3 rounded-2xl border border-line bg-surface p-5 text-sm text-muted">
          No positions yet. <Link href="/" className="text-accent underline">Pick a market</Link> and back a side.
        </div>
      ) : (
        <ul className="mt-3 space-y-3">
          {[...new Set(positions.map(position=>position.gw))].sort((left,right)=>right-left).map(gw=><li key={gw}><h3>Gameweek {gw}</h3><ul>{[...open,...settled].filter(position=>position.gw===gw).map((p) => (
            <li key={p.marketPda + p.side} className="rounded-2xl border border-line bg-surface p-4">
              <Link href={`/m/${encodeURIComponent(p.specId)}`} className="block">
                <div className="flex items-start justify-between gap-2">
                  <div className="display text-base leading-snug">{p.title}</div>
                  {p.settled ? <Chip tone={p.won ? "accent" : "no"}>{p.won ? receipts[p.marketPda] ? "Won" : "Won · claim" : "Lost"}</Chip> : <Chip>{p.settling?"Settling":"Open"}</Chip>}
                </div>
                <div className="mt-2 flex items-end justify-between">
                  <div>
                    <div className="text-xs text-muted">Shares</div>
                    <div className="num text-lg"><span className={p.side === "yes" ? "text-yes" : "text-no"}>{p.sideLabel}</span> × {fmt(p.shares)}</div><div className="small muted">Average cost · {p.averageCost===null?"—":`${fmt(p.averageCost*100,1)}¢`}</div>
                  </div>
                  <div className="text-right">
                    <div className="num text-lg">Value · {fmt(p.value)} <span className="text-xs text-muted">{network.currency}</span></div>
                    <div className={`num text-sm ${p.pnl === null ? "text-muted" : p.pnl >= 0 ? "text-yes" : "text-no"}`}>
                      {p.pnl === null ? "P&L —" : `P&L ${p.pnl >= 0 ? "+" : ""}${fmt(p.pnl)} (${p.pnlPct! >= 0 ? "+" : ""}${fmt(p.pnlPct!, 1)}%)`}
                    </div>
                  </div>
                </div>
              </Link>
              {p.claimable && (receipts[p.marketPda] ? <a href={explorerTx(receipts[p.marketPda].signature)}>Claimed ✓</a> :
                <button onClick={() => claim(p)} disabled={claiming !== null} className="mt-3 w-full rounded-xl bg-accent py-3 font-bold text-bg disabled:opacity-50">
                  {claiming === p.marketPda ? "Claiming…" : `Claim ${fmt(p.shares)} ${network.currency}`}
                </button>
              )}
            </li>
          ))}</ul></li>)}
        </ul>
      )}

      <LpPositions onTotal={setPool}/>
      </>}{history&&<section className="section panel p-4"><h2>History</h2>
      {trades.length ? trades.map(trade=>{const l=tradeTitle(trade);return <div className="account-history" key={trade.sig}><span className="chip">{trade.action==="buy"?"Bought":"Sold"}</span><strong>{fmt(trade.shares)} {l.side}</strong><span className="num">{fmt(trade.usdc)} {network.currency}</span><Link href={`/m/${encodeURIComponent(trade.specId)}`}>{l.title}</Link><time>{new Date(trade.ts).toLocaleString()}</time><a href={explorerTx(trade.sig)}>View transaction</a></div>;}) : <p className="muted">No trades recorded for this wallet.</p>}
      </section>}
    </>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <div className="text-[11px] uppercase tracking-wide text-muted">{label}</div>
      <div className="num mt-1 text-2xl">{value}</div>
      <div className="text-xs text-muted">{unit}</div>
    </div>
  );
}
