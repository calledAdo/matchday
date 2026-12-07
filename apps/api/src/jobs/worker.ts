import { insertTrade as sqlInsertTrade } from "../db/queries/trades";
import { insertEvent as sqlInsertEvent } from "../db/queries/lp_events";
import { advance as sqlAdvance, lastSignature as sqlLastSignature } from "../db/queries/indexer_cursors";
import { indexable as sqlIndexable, markResolved as sqlMarkResolved, pendingAccruals as sqlPendingAccruals } from "../db/queries/markets";
import { insertTradePrice as sqlInsertTradePrice, sample as sqlSample } from "../db/queries/price_points";
import { setTimeout as delay } from 'node:timers/promises';
import { network } from '@matchday/chain/network';
import { readOnlyClient } from '@matchday/chain/client';
import { fetchMarketStates } from '@matchday/chain/markets';
import { classify,type RawTransaction } from '@matchday/chain/classifier';
import { db } from '../db/pool';
import { computeLedger } from '../services/ledger';

async function rpc<T>(method:string,params:unknown[]):Promise<T> {
  for (let attempt=0; ; attempt++) {
    const result = await fetch(network.rpcUrl,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(30000)});
    if(result.status===429 && attempt<5) { await delay(1000*2**attempt); continue; }
    if(!result.ok) throw new Error(`RPC ${method} HTTP ${result.status}`);
    const body=await result.json();
    if(body.error || body.result==null) throw new Error(`RPC ${method} unavailable`);
    return body.result;
  }
}
async function indexMarket(market:string,cursor?:string) {
  const signatures:string[]=[];
  let before:string|undefined;
  for (;;) {
    const page=await rpc<{signature:string}[]>('getSignaturesForAddress',[market,{until:cursor,before,limit:1000,commitment:'finalized'}]);
    signatures.push(...page.map(row=>row.signature));
    if(page.length<1000) break;
    before=page.at(-1)!.signature;
  }
  signatures.reverse();
  for(let offset=0;offset<signatures.length;offset+=2) {
    const batch=await Promise.all(signatures.slice(offset,offset+2).map(signature=>rpc<RawTransaction>('getTransaction',[signature,{maxSupportedTransactionVersion:0,commitment:'finalized'}])));
    for(const tx of batch) {
      const client=await db.connect();
      const sig=tx.transaction.signatures[0];
      try {
        await client.query('BEGIN');
        for(const event of classify(tx,market)) {
          if(event.kind==='trade') {
            if(!event.shares) continue;
            // price on the curve, without the 2% fee: buys pay usdc incl. fee, sells receive usdc after fee
            const fees=event.feeCreator+event.feeDao;
            const avg=(event.direction==='buy'?event.usdc-fees:event.usdc+fees)/event.shares;
            const inserted=await client.query(sqlInsertTrade,[sig,market,tx.slot,tx.blockTime,event.wallet,event.side,event.direction,event.usdc,event.shares,avg,event.creatorExact,event.feeDao]);
            if(inserted.rowCount) await client.query(sqlInsertTradePrice,[market,tx.blockTime,event.side==='yes'?avg:1-avg]);
          } else await client.query(sqlInsertEvent,[sig,market,event.wallet,event.kind,event.principalExact,event.shares,tx.blockTime]);
        }
        await client.query(sqlAdvance,[market,sig]);
        await client.query('COMMIT');
      } catch(error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
    }
    await delay(400);
  }
}
export async function runWorker(signal:AbortSignal) {
  let sampleAt=0;
  while(!signal.aborted) {
    const {rows}=await db.query(sqlIndexable);
    for(const row of rows) {
      if(signal.aborted) return;
      try { await indexMarket(row.market_pda,row.last_signature ?? undefined); } catch(error) { console.error('Indexing retry',row.market_pda,error instanceof Error ? error.message : 'RPC failure'); }
    }
    if(Date.now()>=sampleAt && !signal.aborted) {
      const expired=rows.filter(row=>Number(row.end_ts)*1000<=Date.now());
      for(const state of await fetchMarketStates(readOnlyClient(),expired.map(row=>row.market_pda)).catch(()=>[])) {
        if(!state.resolved || !state.winningSide) continue;
        const cursor=(await db.query(sqlLastSignature,[state.pda])).rows[0];
        await indexMarket(state.pda,cursor?.last_signature);
        await db.query(sqlMarkResolved,[state.pda,state.winningSide]);
      }
      const settled=await db.query(sqlPendingAccruals);
      for(const row of settled.rows) await computeLedger(row.market_pda).catch(error=>console.error('Ledger pending',row.market_pda,error.message));
      const open=rows.filter(row=>Number(row.end_ts)*1000>Date.now());
      const states=await fetchMarketStates(readOnlyClient(),open.map(row=>row.market_pda)).catch(()=>{console.error('Market price sample unavailable');return [];});
      for(const state of states) if(state.priceYes!=null) await db.query(sqlSample,[state.pda,state.priceYes]);
      sampleAt=Date.now()+300000;
    }
    await delay(10000,undefined,{signal}).catch(()=>{});
  }
}
