"use client";
import {useCallback,useEffect,useState} from 'react';
import {PublicKey} from '@solana/web3.js';
import {lpOwnership,lpTokens,redeemableValue} from './lp-value';
import {marketState} from '@matchday/chain/pm-amm-helpers';
import {network} from '@matchday/chain/network';
import {explorerTx} from '@matchday/chain/config';
import {marketLabels} from '@matchday/core/app/market-meta';
import {useToast,useWallet} from '../shell/providers';
import {useMarkets,usePoll} from '../shell/hooks';
import {fmt} from '../shell/ui';

export function LpPositions({marketId,onTotal,showActions=true,hideEmpty=false}:{hideEmpty?:boolean;showActions?:boolean;marketId?:string;onTotal?:(total:number)=>void}){
  const {publicKey,client,connection,refresh}=useWallet(),toast=useToast();
  const [percentage,setPercentage]=useState('100');
  const bps=/^\d{1,3}(\.\d{1,2})?$/.test(percentage)?Math.round(Number(percentage)*100):0;
  const valid=bps>0&&bps<=10000;
  const address=publicKey?.toBase58();
  const events=usePoll<{markets:{market_pda:string;created_by:string|null}[]}>(address?`/api/wallets/${address}/liquidity`:null);
  const markets=useMarkets('all').data;
  const [loaded,setLoaded]=useState(false);
  const [positions,setPositions]=useState<{pda:string;fraction:number;value:number;withdrawable:boolean;claimable:boolean;owner:string}[]>([]),[busy,setBusy]=useState(false);
  const load=useCallback(async()=>{
    if(!client||!publicKey||(!marketId&&!events.data))return;
    const marketsToLoad=marketId?[{market_pda:marketId}]:(events.data?.markets??[]);
    const rows=await Promise.all(marketsToLoad.map(async row=>{
      const pda=new PublicKey(row.market_pda);
      const [lp,account]=await Promise.all([client.fetchLpPosition(pda,publicKey),client.fetchMarket(pda)]);
      if(!lp||!account||(lp.shares.isZero()&&lp.excessYes.isZero()&&lp.excessNo.isZero()))return [];
      const state=marketState(account),ownership=lpOwnership(lp.shares,account.totalLpShares),{shares,fraction}=ownership;
      const yes=lpTokens(ownership,state.x,account.cumYesPerShare.sub(lp.yesPerShareCheckpoint),Number(lp.excessYes.toString()));
      const no=lpTokens(ownership,state.y,account.cumNoPerShare.sub(lp.noPerShareCheckpoint),Number(lp.excessNo.toString()));
      const vault = await connection.getTokenAccountBalance(account.vault);
      return [{pda:row.market_pda,fraction,value:redeemableValue(yes.total,no.total,state.price,Number(vault.value.amount)),claimable:yes.pending>0||no.pending>0,withdrawable:shares>0&&!account.resolved,owner:publicKey.toBase58()}];
    }));setLoaded(true);setPositions(rows.flat());onTotal?.(rows.flat().reduce((sum,row)=>sum+row.value,0));
  },[client,connection,publicKey,events.data,marketId,onTotal]);
  useEffect(()=>{void load().catch(()=>{});},[load]);
  const refreshEvents=events.refresh;
  useEffect(()=>{
    const reload=()=>{if(marketId)void load().catch(()=>{});else void refreshEvents();};
    window.addEventListener('matchday-liquidity',reload);
    return ()=>window.removeEventListener('matchday-liquidity',reload);
  },[load,marketId,refreshEvents]);
  async function act(key:string,withdraw:boolean){
    const market=markets?.markets.find(item=>item.marketPda===key);
    if(!client||!publicKey||!market)return;
    if(withdraw&&events.data?.markets.find(row=>row.market_pda===key)?.created_by===address&&Date.now()<market.endTs*1000&&!window.confirm('Withdrawing before the market ends gives up your 50% curator share of fees on this market.'))return;
    setBusy(true);
    try {
      const pda=new PublicKey(key),lp=await client.fetchLpPosition(pda,publicKey);
      if(!lp)throw new Error('Position unavailable');
      const units=marketId?lp.shares.muln(bps).divn(10000):lp.shares;
      if(withdraw&&(!valid||units.isZero()))throw new Error('Enter a larger percentage.');
      const sig=withdraw?await client.send.withdrawLiquidity(pda,units):await client.send.claimLpResiduals(pda);
      let text=withdraw?'Liquidity withdrawn.':'Residual shares claimed.';
      if(withdraw){
        const receipt=await connection.getParsedTransaction(sig,{commitment:'confirmed',maxSupportedTransactionVersion:0}).catch(()=>null);
        if(receipt?.meta){
          const labels=marketLabels(market.kind,market.question,market.gw,market.matchup);
          const deltas=[client.yesMint(pda),client.noMint(pda)].map(mint=>{
            const total=(balances:typeof receipt.meta.preTokenBalances)=>balances?.filter(row=>row.owner===address&&row.mint===mint.toBase58()).reduce((sum,row)=>sum+Number(row.uiTokenAmount.uiAmountString),0)??0;
            return total(receipt.meta?.postTokenBalances)-total(receipt.meta?.preTokenBalances);
          });
          text=`You got back ${fmt(deltas[0])} ${labels.yes} and ${fmt(deltas[1])} ${labels.no} shares. They pay out when the market settles; sell them any time.`;
        }
      }
      toast({kind:'ok',text,href:explorerTx(sig)});window.dispatchEvent(new Event('matchday-liquidity'));void refresh().catch(()=>{});
    }catch(cause){toast({kind:'err',text:cause instanceof Error?cause.message:'Transfer failed'});}finally{setBusy(false);}
  }
  const visible=positions.filter(row=>row.owner===address);
  if (hideEmpty && !visible.length) return null;
  if (marketId && hideEmpty && !showActions) return (
    <section className="market-position">
      <h2>Your pool position</h2>
      {visible.map(row => <dl key={row.pda}>
        <dt>Your pool share</dt><dd>{fmt(row.fraction * 100)}%</dd>
        <dt>Current value</dt><dd>{fmt(row.value)} {network.currency}</dd>
      </dl>)}
    </section>
  );
  return visible.length?<section className="section panel p-4">{hideEmpty && <h2>Your pool position</h2>}{!marketId&&<h2>Your pools</h2>}{visible.map(row=>{const market=markets?.markets.find(item=>item.marketPda===row.pda);return <article key={row.pda}><strong>{market?.matchup?.title||market?.question}</strong><p>Your pool share · {fmt(row.fraction*100)}%</p><p>Current value · {fmt(row.value)} {network.currency}</p>{showActions&&<>{marketId&&row.withdrawable&&<label className="field">Percentage to withdraw<input inputMode="decimal" value={percentage} onChange={event=>setPercentage(event.target.value)}/></label>}<div className="row wrap">{row.claimable&&<button className="btn" disabled={busy||!market} onClick={()=>act(row.pda,false)}>Claim residuals</button>}{row.withdrawable&&<button className="btn" disabled={busy||!market||!row.withdrawable||!valid} onClick={()=>act(row.pda,true)}>{marketId?'Withdraw':'Withdraw all'}</button>}</div></>}</article>;})}</section>:<section className="section panel p-4">{!marketId&&<h2>Your pools</h2>}{marketId&&<><p>Your pool share · {loaded?"0.00%":"—"}</p><p>Current value · {loaded?"0.00":"—"} {network.currency}</p></>}<p>{loaded?"No pool positions to withdraw.":"Loading pool positions…"}</p></section>;
}
