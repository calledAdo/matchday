"use client";
import { network } from '@matchday/chain/network';
import {useSearchParams} from 'next/navigation';
import {useCentre} from '../../features/shell/context';
import {usePositions} from '../../features/account/use-positions';
import Portfolio from '../../features/account/portfolio';
import FplSettings from '../../features/account/fpl-settings';
import Link from "next/link";
import { useState } from "react";
import { useEntry,useWallet } from "../../features/shell/providers";
import { Page } from "../../features/shell/shell";
export default function Me(){
 const wallet=useWallet(); const pk=wallet.publicKey;
 const {entryId,team,clear}=useEntry(); const [showKey,setShowKey]=useState(false);
 const selected=useSearchParams().get('tab');
 const tabs=['bets','history','wallet','settings'];const tab=selected&&tabs.includes(selected)?selected:'bets';
 const {ownerProfile}=useCentre();const {positions,loading,trades}=usePositions();
 function exportActivity(){
   const url=URL.createObjectURL(new Blob([JSON.stringify(trades,null,2)],{type:"application/json"}));
   const link=document.createElement("a");link.href=url;link.download="matchday-trades.json";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 const pnl=loading||positions.some(position=>position.pnl===null)?'—':positions.reduce((sum,position)=>sum+(position.pnl??0),0).toFixed(2);
 return <Page><div className="page-heading"><div><h1>{team?.name??'Your Matchday'}</h1><p>{wallet.balances?.usdc.toFixed(2)??'—'} {network.currency} · P&amp;L {pnl}</p></div>{!ownerProfile&&<Link className="btn" href="/curators/new">Become a curator</Link>}</div>
 <nav className="profile-tabs" aria-label="Account tabs">{tabs.map(name=><Link className="capitalize" aria-current={tab===name?'page':undefined} href={`/me?tab=${name}`} key={name}>{name}</Link>)}</nav>
 {tab==='settings'?<section className="section"><h2>FPL team</h2><p>{team?.name??'No FPL team linked'}</p>{entryId&&<button className="btn" onClick={clear}>Unlink FPL team</button>}<FplSettings/><p>Appearance · Electric night</p></section>:tab!=='wallet'?<Portfolio key={String(pk)} history={tab==='history'}/>:      <section className="mt-3 rounded-2xl border border-line bg-surface p-4 text-sm">
        <h2>{wallet.kind === "solflare" ? "Your Solflare wallet" : "Your play wallet"}</h2><p className="num text-3xl">{wallet.balances?.usdc.toFixed(2)??"—"} {network.currency}</p><p>Gas status · {wallet.status} · {wallet.balances?.sol.toFixed(4)??"—"} SOL</p>
        {wallet.kind === "burner" && <p className="text-muted">Your play wallet lives in this browser. Devnet only, no real money.</p>}
        <p className="num mt-2 break-all text-xs text-muted">{pk?.toBase58()}</p>
        <div className="mt-3 flex flex-wrap gap-2"><button className="btn" onClick={exportActivity}>Export trade activity</button><Link className="btn" href="/me?tab=settings">{entryId?"Manage linked team":"Link your FPL team"}</Link></div><div className="section">
          {wallet.kind === "burner" && <><button onClick={() => setShowKey((v) => !v)} className="rounded-lg border border-line px-3 py-2">{showKey ? "Hide key" : "Export key"}</button>
          <h3 className="section">Danger zone</h3><p>Resetting removes access to this play wallet from this browser.</p><button onClick={() => { if (confirm("Reset wallet? You will lose access to this wallet's positions unless you exported the key.")) { wallet.reset(); setShowKey(false); } }} className="rounded-lg border border-no/40 px-3 py-2 text-no">Reset wallet</button></>}
        </div>
        {wallet.kind === "burner" && showKey && (
          <div className="mt-3 rounded-xl bg-bg p-3">
            <p className="text-xs text-warn">Anyone with this key controls the wallet. It imports into Phantom.</p>
            <p className="num mt-2 break-all text-xs">{wallet.exportKey()}</p>
            <button onClick={() => navigator.clipboard?.writeText(wallet.exportKey() ?? "")} className="mt-2 rounded-lg border border-line px-3 py-1.5 text-xs">Copy</button>
          </div>
        )}
      </section>}</Page>;
}
