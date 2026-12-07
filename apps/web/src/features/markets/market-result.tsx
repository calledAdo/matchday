"use client";
import { useState } from 'react';
import { PublicKey } from '@solana/web3.js';
import { network } from '@matchday/chain/network';
import { explorerTx } from '@matchday/chain/config';
import { friendlyError } from '@matchday/core/app/errors';
import { marketLabels } from '@matchday/core/app/market-meta';
import type { MarketItem } from '@matchday/core/app/types';
import { usePositions } from '../account/use-positions';
import { useWallet, useToast } from '../shell/providers';
import { fmt } from '../shell/ui';

export function MarketResult({market}:{market:MarketItem}) {
  const wallet=useWallet(), toast=useToast();
  const {positions,loadBalances}=usePositions();
  const [busy,setBusy]=useState(false);
  const [receipt,setReceipt]=useState<{owner:string;signature:string}|null>(null);
  const winner=market.live?.winningSide??market.resolved?.side;
  if (!winner) return null;
  const labels=marketLabels(market.kind,market.question,market.gw,market.matchup);
  const evidence=market.proposal?.evidence;
  const scores=market.kind==='captain_clash' ? market.subjects.slice(0,2).map(player=>evidence?.[`player_${player.id}_points`]) : [evidence?.team_a_total,evidence?.team_b_total];
  const position=positions.find(row=>row.marketPda===market.marketPda&&row.side===winner);
  async function claim(){
    if (!wallet.client||!wallet.publicKey||busy) return;
    setBusy(true);
    try {
      const signature=await wallet.client.send.claimWinnings(new PublicKey(market.marketPda));
      setReceipt({owner:String(wallet.publicKey),signature});
      await Promise.all([loadBalances(),wallet.refresh()]);
    } catch(error){toast({kind:'err',text:friendlyError(error)});} finally {setBusy(false);}
  }
  return <section className="section panel p-4" aria-label="Final result"><h2>{labels[winner].replace(/ or tie$/, '')} won{scores.length===2&&scores.every(score=>typeof score==='number')&&` · ${scores[winner==='yes'?0:1]} pts vs ${scores[winner==='yes'?1:0]} pts`}</h2>
    {receipt?.owner===String(wallet.publicKey) ? <a href={explorerTx(receipt.signature)}>Claimed ✓</a> : position&&<p>You won {fmt(position.shares)} {network.currency} <button className="btn" disabled={busy} onClick={claim}>{busy?'Claiming…':'Claim'}</button></p>}
  </section>;
}
