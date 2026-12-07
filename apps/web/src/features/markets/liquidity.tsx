"use client";
import { LpPositions } from '../account/lp-positions';
import { usePoll } from '../shell/hooks';
import { fmt } from '../shell/ui';
import { network } from '@matchday/chain/network';
import { useEffect,useState } from 'react';
import { ComputeBudgetProgram,PublicKey } from '@solana/web3.js';
import { getAssociatedTokenAddressSync } from '@solana/spl-token';
import { CU } from '@pm-amm/sdk';
import { i80f48ToNumber,simulateLpDeposit } from '@pm-amm/sdk/math';
import type { MarketAccount } from '@pm-amm/sdk';
import { useWallet,useToast } from '../shell/providers';
import { explorerTx } from '@matchday/chain/config';
import { marketState } from '@matchday/chain/pm-amm-helpers';
import { usdcToRaw } from '@matchday/chain/units';

export function LiquidityPanel({market,closed,labels}:{market:string;closed:boolean;labels:{yes:string;no:string}}) {
  const {client,publicKey,refresh,connection,balances}=useWallet();
  const [mode,setMode]=useState<'deposit'|'withdraw'>('deposit');
  const earnings=usePoll<{accruals:{market_pda:string;role:string;amount:string}[]}>(publicKey?`/api/wallets/${publicKey}/earnings`:null);
  const fees=earnings.data?.accruals.filter(row=>row.market_pda===market&&row.role==='lp').reduce((sum,row)=>sum+Number(row.amount)/1e6,0);
  const toast=useToast();
  const [amount,setAmount]=useState('1');
  const [account,setAccount]=useState<MarketAccount|null>(null);
  const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const [vault,setVault]=useState<number|null>(null);
  useEffect(()=>{let active=true;const load=async()=>{
    const value=await client?.fetchMarket(new PublicKey(market));
    if(!value)return;
    const balance=await connection.getTokenAccountBalance(value.vault);
    if(active){setAccount(value);setVault(Number(balance.value.amount)/1e6);}
  };const reload=()=>{void load().catch(()=>{if(active)setVault(null);});};reload();
  const timer=setInterval(reload,15000);window.addEventListener('matchday-liquidity',reload);
  return ()=>{active=false;clearInterval(timer);window.removeEventListener('matchday-liquidity',reload);};},[client,connection,market]);
  const raw=/^\d{1,9}(\.\d{1,6})?$/.test(amount)?usdcToRaw(amount):0n;
  const state=account&&marketState(account);
  const estimate=state&&!closed&&!state.expired&&account&&raw>0n?simulateLpDeposit(Number(raw),state.price,state.lEff,i80f48ToNumber(account.totalLpShares),state.secondsLeft,i80f48ToNumber(account.lZero)):null;
  const insufficient=balances!=null&&raw>BigInt(Math.round(balances.usdc*1e6));
  const largestReserve=Math.max(state?.x??0,state?.y??0);
  const surplus=state&&largestReserve>0?Number(raw)*Math.abs(state.x-state.y)/largestReserve/1e6:0;
  async function deposit(){
    if(!client||!publicKey||!raw)return;
    setBusy(true);
    try {
      const pda=new PublicKey(market);
      const balance=await connection.getTokenAccountBalance(getAssociatedTokenAddressSync(client.collateralMint,publicKey));
      if(BigInt(balance.value.amount)<raw)throw new Error(`Insufficient ${network.currency}. Available: ${fmt(Number(balance.value.uiAmountString))}.`);
      const ix=await client.ix.depositLiquidity({market:pda,signer:publicKey,amount:raw});
      const signature=await client.sendIxs([ComputeBudgetProgram.setComputeUnitLimit({units:CU.HEAVY}),ix]);
      setMessage('');toast({kind:'ok',text:'Liquidity deposited.',href:explorerTx(signature)});window.dispatchEvent(new Event('matchday-liquidity'));await Promise.all([client.fetchMarket(pda).then(setAccount),refresh()]);
    } catch(error){setMessage(error instanceof Error?error.message:'Deposit failed');} finally{setBusy(false);}
  }
  return <section className="section panel p-4 liquidity"><h2>Provide liquidity</h2>
    <p>Pool size (vault collateral) · {vault!==null?fmt(vault):'—'} {network.currency}</p>
    <p>Your fees earned · {fees===undefined?'—':fmt(fees)} {network.currency}</p>
    <p>You earn a share of the 40% LP fee allocation, proportional to your pool share.</p>
    <p>Withdrawing returns shares of both sides.</p><p>After settlement, winning shares pay out.</p>
    {!closed&&!state?.resolved&&<div className="profile-tabs">{(['deposit','withdraw'] as const).map(view=><button className="btn capitalize" aria-pressed={mode===view} key={view} onClick={()=>setMode(view)}>{view}</button>)}</div>}
    <LpPositions key={String(publicKey)} marketId={market} showActions={closed||state?.resolved||mode==='withdraw'}/>
    {!closed&&!state?.resolved&&mode==='deposit'&&<><label className="field">Deposit amount · {network.currency}<input value={amount} inputMode="decimal" onChange={event=>setAmount(event.target.value)}/></label>
    {estimate&&<p>You pay {fmt(Number(amount))} {network.currency} for approximately {fmt(estimate.newShares/1e6)} LP shares{surplus>0&&state?` plus ${fmt(surplus)} excess ${state.x<state.y?labels.yes:labels.no} shares`:''}.</p>}
    {insufficient&&<p role="alert">Insufficient {network.currency}. Available: {fmt(balances.usdc)}.</p>}
    <p>Your share from this deposit · {estimate?fmt(estimate.poolSharePct)+'%':'—'}</p>
    <button className="btn" disabled={!balances||insufficient||closed||busy||!raw||!state||state.expired||!client} onClick={deposit}>{closed?'Deposits closed':busy?'Depositing…':'Deposit play money'}</button></>}
    <p role="status">{message}</p></section>;
}
