import { network } from '@matchday/chain/network';
import { byOwner as sqlByOwner, idExists as sqlIdExists } from "../db/queries/curators";
import { recordPublication as sqlRecordPublication } from "../db/queries/markets";
import { openPrice as sqlOpenPrice } from "../db/queries/price_points";
import { listWithStats as sqlListWithStats, lockWeek as sqlLockWeek, expireDrafts as sqlExpireDrafts, weekInventory as sqlWeekInventory, insertDraft as sqlInsertSubmission, markCreated as sqlMarkCreated } from "../db/queries/submissions";
import { insertDraft as sqlInsertDraft, byId as sqlById, recordSignature as sqlRecordSignature } from "../db/queries/publish_drafts";
import { config } from "../config";
import { db } from '../db/pool';
import { getElementSummary, getBootstrap,getFixtures } from '@matchday/fpl/client';
import { validate,isSubmission,specId } from '@matchday/core/curators/validate';
import { priceMatchup } from '@matchday/core/curators/price';
import { canCurate } from './curators/profiles';
import { randomUUID } from 'node:crypto';
import bs58 from 'bs58';
import { LAMPORTS_PER_SOL,PublicKey,Transaction } from '@solana/web3.js';
import { usdcBalance } from '@matchday/chain/balances';
import { TOPUP_BUFFER_LAMPORTS } from './gas/curator';
import { topUpCuratorGas } from './gas';
import { buildPublication,chainConnection } from './publication';
import { verifyCuratorWire } from './wire';
import { formatUsdc,usdcToRaw } from '@matchday/chain/units';

export async function listMatchups(gw?:number,curator?:string) {
  const result=await db.query(sqlListWithStats,[gw,curator]);
  return {submissions:result.rows.map(row=>({...row.payload,id:row.id,status:row.status,volume:row.volume??'0',creatorFee:row.fee??'0',share:row.share,withdrew:row.withdrew}))};
}

export async function prepareMatchup(publish:boolean,payload:Record<string,unknown>,owner:string|null) {
  const invalid=(error:string,status:number)=>({statusCode:status,body:{ok:false,error,errors:[error]}});
  const seedInput=payload.seedUsdc;
  delete payload.seedUsdc;
  if(publish) {
    if(!owner || !canCurate(owner)) return invalid('Curator signature required',403);
    const profile=await db.query(sqlByOwner,[owner]);
    if(!profile.rowCount) return invalid('Create a profile first',403);
    payload.curatorId=profile.rows[0].id;
  }
  if(!isSubmission(payload)) return invalid('Invalid submission',400);
  if(!(await db.query(sqlIdExists,[payload.curatorId])).rowCount) return invalid('Unknown curator',400);
  const [bootstrap,fixtures]=await Promise.all([getBootstrap(),getFixtures(payload.gw)]);
  const client=await db.connect();
  try {
    await client.query('BEGIN');
    await client.query(sqlLockWeek,[payload.gw]);
    await client.query(sqlExpireDrafts,[payload.gw]);
    const {rows}=await client.query(sqlWeekInventory,[payload.gw]);
    const count=new Set(rows.filter(row=>row.curator===payload.curatorId && row.status!=='rejected').map(row=>row.id)).size;
    const {errors,question,closesAt,endTs}=validate(payload,bootstrap,fixtures,count);
    if(errors.length || !closesAt) return invalid(errors.join(' ') || 'Matchup is closed',400);
    if(!publish) {
      await client.query('COMMIT');
      return {statusCode:200,body:{ok:true,errors,question,closesAt,...await priceMatchup(payload,payload.gw,{bootstrap,summary:getElementSummary})}};
    }
    if(rows.filter(row=>row.status==='pending').length>=50) return invalid('Pending queue is full',409);
    const id=specId(payload,new Set(rows.map(row=>row.id)));
    if(typeof seedInput!=='string'||!/^\d{1,14}(\.\d{1,6})?$/.test(seedInput)||!owner||!endTs) return invalid('Invalid opening liquidity',400);
    const seed=usdcToRaw(seedInput);
    if(seed<=0n || seed<usdcToRaw(config.MIN_CURATOR_SEED)) return invalid('Opening liquidity is below the minimum',400);
    const conn=await chainConnection(), ownerKey=new PublicKey(owner);
    const walletUsdc=await usdcBalance(conn,ownerKey).catch(()=>0);
    if(usdcToRaw(walletUsdc.toFixed(6))<seed) return invalid(`Your opening liquidity is ${formatUsdc(seed)} ${network.currency}, but this wallet holds ${walletUsdc.toFixed(2)}. Lower it or add funds.`,400);
    const {initialPriceBps}=await priceMatchup(payload,payload.gw,{bootstrap,summary:getElementSummary});
    const built=await buildPublication(owner,seed,question,endTs,initialPriceBps);
    const needed=built.creationLamports+20_000;
    if(await conn.getBalance(ownerKey)<needed+TOPUP_BUFFER_LAMPORTS && !(await topUpCuratorGas(ownerKey,needed))) return invalid(`Publishing needs about ${(needed/LAMPORTS_PER_SOL).toFixed(3)} SOL for the creation cost and fees. Add SOL to this wallet and try again.`,402);
    const draftId=randomUUID();
    const entry={specId:id,gw:payload.gw,kind:'curator_matchup',circle:'global',marketPda:built.marketPda,marketId:built.marketId,question,matchup:payload,initialPriceBps,endTs,seedUsdc:formatUsdc(seed)};
    await client.query(sqlInsertSubmission,[id,payload.gw,payload.curatorId,payload,closesAt]);
    await client.query(sqlInsertDraft,[draftId,id,owner,built.partial,built.lastValidBlockHeight,entry,closesAt]);
    await client.query('COMMIT');
    return ({statusCode:201,body:{id:draftId,specId:id,marketPda:built.marketPda,creationLamports:built.creationLamports,transaction:built.partial.toString('base64')}});
  } finally { await client.query('ROLLBACK');client.release(); }
}

export async function sendMatchup(id:string,transaction:string) {
  const draft=(await db.query(sqlById,[id])).rows[0];
  if(!draft) return ({statusCode:404,body:{error:'Unknown draft'}});
  const wire=verifyCuratorWire(draft.partial_tx,Buffer.from(transaction,'base64'),draft.owner);
  const signature=bs58.encode(wire.subarray(1,65));
  const conn=await chainConnection();
  const seen=(await conn.getSignatureStatuses([signature],{searchTransactionHistory:true})).value[0];
  if(seen?.err) return ({statusCode:409,body:{error:'Transaction failed'}});
  if(!seen && Date.now()>=draft.expires_at.getTime()) return ({statusCode:410,body:{error:'Draft expired'}});
  if(!seen) {
    try {await conn.sendRawTransaction(wire);}
    catch(error) {
      const text=String((error as Error)?.message??error);
      return ({statusCode:409,body:{error:/insufficient|0x1\b|lamports/i.test(text)?'Not enough SOL or mUSDC in this wallet to publish.':'Submission status is unknown. Check your wallet activity before trying again.'}});
    }
  }
  const blockhash=Transaction.from(wire).recentBlockhash!;
  if(!seen || seen.confirmationStatus==='processed') {
    const confirmation=await conn.confirmTransaction({signature,blockhash,lastValidBlockHeight:Number(draft.last_height)},'confirmed');
    if(confirmation.value.err) return ({statusCode:409,body:{error:'Transaction failed'}});
  }
  const client=await db.connect();
  try {
    await client.query('BEGIN');
    const entry={...draft.registry,txSig:signature,createdAt:new Date().toISOString()};
    const inserted=await client.query(sqlRecordPublication,[entry.specId,entry.gw,entry.kind,entry.marketPda,entry.marketId,entry.question,entry.matchup,entry.initialPriceBps,entry.endTs,entry.createdAt,draft.owner,entry]);
    if(inserted.rowCount) await client.query(sqlOpenPrice,[entry.marketPda,entry.createdAt,entry.initialPriceBps/10000]);
    await client.query(sqlMarkCreated,[entry.specId]);
    await client.query(sqlRecordSignature,[id,signature]);
    await client.query('COMMIT');
    return {statusCode:200,body:{signature,id:entry.specId,marketPda:entry.marketPda}};
  } finally {await client.query('ROLLBACK');client.release();}
}

