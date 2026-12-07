"use client";
import { useEffect,useState } from 'react';
import { explorerTx } from '@matchday/chain/config';
import { fmt } from '../shell/ui';
import { network } from '@matchday/chain/network';
import type { MarketItem } from '@matchday/core/app/types';
import { usePoll } from '../shell/hooks';
import { useWallet } from '../shell/providers';
import { signedHeaders } from '../curators/sign';

export function Earnings({address,markets,onFees}:{address:string;markets:MarketItem[];onFees:(value:number)=>void}) {
  const wallet=useWallet();
  const base=`/api/wallets/${address}`;
  const {data,error,refresh}=usePoll<{claimableMicro:string;accruals:{market_pda:string;role:string;amount:string;paid:boolean}[]}>(`${base}/earnings`);
  const [id,setId]=useState(''),[busy,setBusy]=useState(false),[status,setStatus]=useState(''),[signature,setSignature]=useState('');
  async function claim(){
    const attempt=id||crypto.randomUUID();
    setBusy(true);setId(attempt);setSignature('');
    try {
      const body=JSON.stringify({id:attempt});
      const response=await fetch(`${base}/claim`,{method:'POST',headers:{'content-type':'application/json',...await signedHeaders(wallet,'claim',body)},body});
      const result=await response.json();
      if(!response.ok){if(response.status===409)setId(result.id??'');throw new Error(result.error||'Claim unavailable');}
      setStatus(result.status);setSignature(result.signature);
      if(result.status!=='prepared')setId('');
      await Promise.all([refresh(),wallet.refresh()]);
    }catch(cause){setStatus(cause instanceof Error?cause.message:'Claim unavailable');}finally{setBusy(false);}
  }
  useEffect(()=>{if(data)onFees(Number(data.claimableMicro)/1e6);},[data,onFees]);
  if(data&&!data.accruals.some(row=>row.role!=='house'&&BigInt(row.amount)>0n))return null;
  const below=BigInt(data?.claimableMicro??0)<1000000n;
  return <section id="earnings" className="section panel p-4"><h2>Earnings</h2>{data?<><p>{fmt(Number(data.claimableMicro)/1e6)} {network.currency} claimable</p>{[...new Set(data.accruals.filter(row=>row.role!=='house').map(row=>row.market_pda))].map(pda=>{const market=markets.find(item=>item.marketPda===pda);return <div key={pda}><strong>{market?.matchup?.title||market?.question||'Market'}</strong>{data.accruals.filter(row=>row.market_pda===pda&&row.role!=='house').map(row=><p key={row.role}>{row.role==='lp'?'Liquidity share':'Curator share'} · {fmt(Number(row.amount)/1e6)} {network.currency} {row.paid&&<span className="chip">Paid</span>}</p>)}</div>;})}{below&&<p>Claimable from 1 {network.currency}</p>}<button className="btn" onClick={claim} disabled={busy||(!id&&below)}>{busy?'Claiming…':id?'Retry claim':'Claim'}</button></>:<p>{error||'Loading earnings…'}</p>}<p role="status">{status} {signature&&<a href={explorerTx(signature)}>View transaction</a>}</p></section>;
}
