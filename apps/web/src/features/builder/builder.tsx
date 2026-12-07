"use client";
import { signedHeaders } from "../curators/sign";
import { useWallet } from "../shell/providers";
import Link from "next/link";
import { useEffect, useState } from "react";
import { FORMAT_MAX, SWATCHES, type CuratedTeam, type MatchupFormat } from "@matchday/core/curators/types";
import { useCentre } from "../shell/context";
import { PlayerPicker } from "./player-picker";
import { Transaction,Keypair } from '@solana/web3.js';
import bs58 from 'bs58';
import { transactionSigners } from '../wallet/solflare';
import { usdcToRaw } from '@matchday/chain/units';

const steps = ["Format", "Team A", "Team B", "Preview", "Publish"];
const firstTeam: CuratedTeam = {name:"",color:"#2F6BFF",away:"#F4F6FF",players:[]};
export function Builder({curatorId,embedded=false}:{curatorId:string;embedded?:boolean}) {
  const {gw,players,markets} = useCentre();
  const [step,setStep] = useState(0);
  const [format,setFormat] = useState<MatchupFormat>("duel");
  const wallet=useWallet();
  const [title,setTitle] = useState("");
  const [teams,setTeams] = useState<[CuratedTeam,CuratedTeam]>([firstTeam,{...firstTeam,color:"#D92B2B"}]);
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  const [receipt,setReceipt] = useState("");
  const [seed,setSeed]=useState('25');
  const [prepared,setPrepared]=useState<{id:string;transaction:string;creationLamports:number;draft:string}|null>(null);
  const index = step===2?1:0;
  const team = teams[index];
  const [budget,setBudget]=useState(100);
  const [capped,setCapped]=useState(false);
  const [formations,setFormations]=useState(["3-4-3","3-4-3"]);
  const [quote,setQuote]=useState("");
  const spend=team.players.reduce((total,id)=>total+(players.find(player=>player.id===id)?.price??0),0);
  const draft=JSON.stringify({gw,format,title,curatorId,a:teams[0],b:teams[1],seedUsdc:seed});
  useEffect(()=>{
    const controller=new AbortController();
    setQuote("");
    if(!teams.every(side=>side.players.length&&side.name.trim())||!curatorId)return;
    const timer=setTimeout(async()=>{
      try {
        const response=await fetch("/api/matchups/quote",{method:"POST",headers:{"content-type":"application/json"},body:draft,signal:controller.signal});
        const result=await response.json();
        if(!controller.signal.aborted)setQuote(response.ok?`${teams[0].name} ${(result.initialPriceBps/100).toFixed(1)}¢ · ${teams[1].name} ${(100-result.initialPriceBps/100).toFixed(1)}¢`:result.errors?.join(" ")||"Quote unavailable");
      } catch {if(!controller.signal.aborted)setQuote("Quote unavailable");}
    },350);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[draft,teams,curatorId]);
  function update(patch:Partial<CuratedTeam>) {const next:[CuratedTeam,CuratedTeam]=[...teams];next[index]={...team,...patch};setTeams(next);}
  async function submit(publish:boolean) {
    setBusy(true);setMessage("");
    try {
      if(publish && usdcToRaw(seed)>usdcToRaw(wallet.balances?.usdc??0)) throw new Error('Opening liquidity exceeds your wallet balance.');
      if(publish && prepared?.draft===draft){
        let tx=Transaction.from(Buffer.from(prepared.transaction,'base64'));
        if(!wallet.publicKey?.equals(tx.feePayer!)) throw new Error('Reconnect the curator wallet.');
        if(wallet.kind==='burner') tx.partialSign(Keypair.fromSecretKey(bs58.decode(wallet.exportKey()!)));
        else {
          const sign=wallet.client && transactionSigners.get(wallet.client);
          if(!sign) throw new Error('Reconnect Solflare.');
          tx=await sign(tx);
        }
        const sent=await fetch(`/api/matchups/${prepared.id}/send`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({transaction:tx.serialize().toString('base64')})});
        const result=await sent.json();
        if(!sent.ok){setPrepared(null);throw new Error(result.error??'Submission failed');}
        setMessage("");setReceipt(result.id);void wallet.refresh();return;
      }
      const response=await fetch(publish?"/api/matchups":"/api/matchups/quote",{method:"POST",headers:{"content-type":"application/json",...(publish?await signedHeaders(wallet,"matchup",draft):{})},body:draft});
      const result=await response.json().catch(()=>null);
      if(!response.ok||!result)throw new Error(result?.error||result?.errors?.join(" ")||"Matchup publishing is unavailable. Your draft is still here.");
      if(publish){setPrepared({...result,draft});setMessage(`You pay ${Number(seed).toFixed(2)} mUSDC opening liquidity plus about ${(result.creationLamports/1e9).toFixed(3)} SOL creation cost and fees. Sign to publish.`);}else{setStep(4);setMessage(`${result.question} · Opening price ${(result.initialPriceBps/100).toFixed(1)}¢`);}
    } catch(error){setMessage(error instanceof Error?error.message:"Request failed");} finally{setBusy(false);}
  }
  const preview = <article className="match-card" aria-label="Matchup preview">
    <small>{format.toUpperCase()} · GW{gw}</small>
    <h3>{title || `${teams[0].name || 'Team A'} vs ${teams[1].name || 'Team B'}`}</h3>
    <div className="price-pair">{teams.map((side, order) => <div key={order} className="panel p-4" style={{borderTopColor:side.color,borderTopWidth:4}}>
      <strong>{side.name || (order ? 'Team B' : 'Team A')}</strong>
      <p>{side.players.map(id => players.find(player=>player.id===id)?.web_name).filter(Boolean).join(', ')}</p>
    </div>)}</div>
    <p>{quote || 'Pick both teams for a live quote'}</p>
  </article>;
  if(receipt)return <section className="panel p-6"><h1>Matchup published.</h1>{preview}<h2>What happens next</h2><p>Share your matchup. Traders can back either side until close, and the result is settled after the points are confirmed.</p><button className="btn" onClick={async()=>{try {await navigator.clipboard.writeText(new URL(`/m/${encodeURIComponent(receipt)}`,location.origin).href);setMessage('Link copied.');} catch {setMessage('Copy the address from View market.');}}}>Copy link</button><p role="status">{message}</p><Link href={`/m/${encodeURIComponent(receipt)}`}>View market →</Link></section>;
  return <>{!embedded&&<div className="page-heading"><div><h1>Build the next big argument.</h1><p>Team builder · GW{gw}</p></div></div>}<ol className="builder-steps" aria-label="Steps">{steps.map((name,order)=><li key={name} className={order===step?"current":order<step?"done":""} aria-current={order===step?"step":undefined}><span className="step-n">{order<step?"✓":order+1}</span>{name}</li>)}</ol><section className="panel p-5 builder-form"><h2>{steps[step]}</h2>
    {step===0&&<><h3>What’s the argument?</h3><p className="muted">Pick a format. We’ll handle the opening price.</p><div className="format-grid">{(Object.keys(FORMAT_MAX) as MatchupFormat[]).map(name=><button key={name} className={`format-option ${format===name?"active":""}`} aria-pressed={format===name} onClick={()=>{setFormat(name);setTeams(teams.map(side=>({...side,players:side.players.slice(0,name==="duel"?1:FORMAT_MAX[name]),captain:side.players.slice(0,name==="duel"?1:FORMAT_MAX[name]).includes(side.captain??-1)?side.captain:undefined})) as [CuratedTeam,CuratedTeam]);}}><strong>{name==="xi"?"XI":name[0].toUpperCase()+name.slice(1)}</strong><small>{name==="duel"?1:FORMAT_MAX[name]} vs {name==="duel"?1:FORMAT_MAX[name]}</small></button>)}</div>{format!=="duel"&&<><label>Budget per team (£m)<input type="number" min="1" value={budget} onChange={event=>setBudget(Number(event.target.value))}/></label><label><input type="checkbox" checked={capped} onChange={event=>setCapped(event.target.checked)}/> Apply a budget cap to both sides</label></>}<h3>Start with a real example</h3><div className="row wrap">{markets.flatMap(market=>market.matchup?[market.matchup]:[]).map((example,index)=><button key={index} className="btn" onClick={()=>{setTeams(example.format==="duel"?[{...example.a,players:example.a.players.slice(0,1),captain:undefined},{...example.b,players:example.b.players.slice(0,1),captain:undefined}]:[example.a,example.b]);setFormat(example.format);setTitle(example.title??"");}}>{example.a.name} vs {example.b.name}</button>)}</div><label>Matchup headline (optional)<input value={title} onChange={event=>setTitle(event.target.value)}/></label></>}
    {(step===1||step===2)&&<><label>Team name<input maxLength={24} value={team.name} onChange={event=>update({name:event.target.value})}/></label>{(["color","away"] as const).map(field=>{const swatches=<fieldset><legend>{field==="color"?"Home colour":"Away colour"}</legend><div className="row wrap">{SWATCHES.map(swatch=><button aria-label={swatch.name} aria-pressed={team[field]===swatch.hex} key={swatch.hex} style={{background:swatch.hex,color:swatch.ink,width:32,height:32,borderRadius:16}} onClick={()=>update({[field]:swatch.hex})}>{team[field]===swatch.hex?"✓":""}</button>)}</div></fieldset>;return field==="away"?<details key={field}><summary>Away colour</summary>{swatches}</details>:<div key={field}>{swatches}</div>;})}<div className="row"><span className="emblem mini" style={{background:team.color,color:SWATCHES.find(swatch=>swatch.hex===team.color)?.ink}}>{team.name.replace(/^the\s+/i,"").slice(0,2)||"FC"}</span><span className="btn" style={{background:team.color,color:SWATCHES.find(swatch=>swatch.hex===team.color)?.ink}}>{team.name||"Team colour preview"}</span></div>{format==="xi"&&<label>Formation<select value={formations[index]} onChange={event=>setFormations(formations.map((value,order)=>order===index?event.target.value:value))}>{["3-4-3","3-5-2","4-4-2","4-3-3","4-5-1","5-3-2","5-4-1","5-2-3"].map(value=><option key={value}>{value}</option>)}</select></label>}<PlayerPicker key={index} players={players} team={team} other={teams[1-index]} otherLabel={index===0?"B":"A"} format={format} formation={formations[index]} remaining={format!=="duel"&&capped?budget-spend:Infinity} update={update}/></>}
    {step>=3&&<><h3>{teams[0].name} vs {teams[1].name}</h3>{teams.map(side=><p key={side.color+side.name}>{side.name} · {side.players.map(id=>players.find(player=>player.id===id)?.web_name+(id===side.captain?" ©":"")).join(", ")}</p>)}</>}
    {step===4&&<><label>Your opening liquidity (mUSDC)<input value={seed} inputMode="decimal" onChange={event=>setSeed(event.target.value)}/></label><p>This is your money in the pool. You earn 50% of this market’s creator fee plus your LP share. You get your liquidity back as the market runs and after it settles, minus what better-informed traders win. Keep it in until the market ends or you lose the curator share.</p></>}
    {preview}{message&&<p role="status">{message}</p>}<div className="row">{step>0&&<button className="btn" disabled={busy} onClick={()=>{setStep(step-1);setMessage("");}}>Back</button>}<button className="btn primary" disabled={busy||(step===0&&!curatorId)||((step===1||step===2)&&(!team.name.trim()||!team.players.length||(format!=="duel"&&capped&&spend>budget)))} onClick={()=>{if(step>=3)void submit(step===4);else{setStep(step+1);}}}>{busy?"Working…":step===4?(prepared?.draft===draft?"Sign and publish":"Publish matchup"):step===3?"Get quote":"Continue"}</button></div></section></>;
}
