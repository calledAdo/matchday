import { lockDrips as sqlLockDrips, checkDrips as sqlCheckDrips, reserve as sqlReserve } from "../db/queries/gas_drips";
import { signTransaction } from "../keeper/keeper";
import { createHash } from 'node:crypto';
import { PublicKey,SystemProgram,Transaction,LAMPORTS_PER_SOL } from '@solana/web3.js';
import { db } from '../db/pool';
import { connection } from '@matchday/chain/client';
import { keeperExists,keeperAddress } from '../keeper/keeper';
import { checkEligibility,DRIP_SOL,isDevnet,MAX_WALLETS_PER_IP } from './gas/policy';
import { curatorTopUp } from './gas/curator';
import { lockCuratorGas as sqlLockCuratorGas, countCuratorGas as sqlCountCuratorGas, reserveCuratorGas as sqlReserveCuratorGas, recordCuratorGas as sqlRecordCuratorGas, releaseCuratorGas as sqlReleaseCuratorGas } from '../db/queries/curator_gas';

export async function dripGas(wallet:string,address:string) {
  const fail=(reason:string,status:number)=>({statusCode:status,body:{ok:false,error:reason,reason}});
  let recipient:PublicKey;
  try { recipient=new PublicKey(wallet);if(!PublicKey.isOnCurve(recipient.toBytes())) return fail('Invalid wallet',400); } catch {return fail('Invalid wallet',400);}
  const conn=connection();
  if(!isDevnet(await conn.getGenesisHash())) return fail('Wrong network',503);
  if(!keeperExists()) return fail('Starter SOL unavailable',503);
  const keeper=keeperAddress();
  const [walletBalance,keeperBalance]=await Promise.all([conn.getBalance(recipient),conn.getBalance(keeper)]);
  const ip=createHash('sha256').update(address).digest('hex');
  const client=await db.connect();
  try {
    await client.query('BEGIN');
    await client.query(sqlLockDrips);
    const {rows}=await client.query(sqlCheckDrips,[wallet,ip]);
    const decision=checkEligibility({isDevnet:true,walletIsKeeper:recipient.equals(keeper),walletSol:walletBalance/LAMPORTS_PER_SOL,keeperSol:keeperBalance/LAMPORTS_PER_SOL,alreadyDripped:rows[0].used,ipOk:Number(rows[0].count)<MAX_WALLETS_PER_IP});
    if(!decision.ok) {await client.query('ROLLBACK');return fail(decision.reason,decision.status);}
    await client.query(sqlReserve,[wallet,ip]);
    const latest=await conn.getLatestBlockhash();
    const tx=new Transaction({feePayer:keeper,...latest}).add(SystemProgram.transfer({fromPubkey:keeper,toPubkey:recipient,lamports:DRIP_SOL*LAMPORTS_PER_SOL}));
    signTransaction(tx);
    const raw=tx.serialize();
    await client.query('COMMIT');
    const signature=await conn.sendRawTransaction(raw);
    const confirmation=await conn.confirmTransaction({...latest,signature},'confirmed');
    if(confirmation.value.err) return fail('Starter SOL failed',502);
    return {statusCode:200,body:{ok:true,signature}};
  } catch {await client.query('ROLLBACK');return fail('Starter SOL unavailable',502);} finally {client.release();}
}


/** Devnet only: send a curator the SOL they are short for matchup creation. Returns false when it cannot. */
export async function topUpCuratorGas(owner:PublicKey,neededLamports:number):Promise<boolean> {
  const conn=connection();
  if(!keeperExists()) return false;
  const devnet=isDevnet(await conn.getGenesisHash());
  const keeper=keeperAddress();
  const [walletLamports,keeperLamports]=await Promise.all([conn.getBalance(owner),conn.getBalance(keeper)]);
  const client=await db.connect();
  let reserved:string|null=null;
  let submitted=false;
  try {
    await client.query('BEGIN');
    await client.query(sqlLockCuratorGas);
    const usedToday=Number((await client.query(sqlCountCuratorGas,[owner.toBase58()])).rows[0].count);
    const decision=curatorTopUp({isDevnet:devnet,walletLamports,neededLamports,keeperLamports,usedToday});
    if(!decision.ok) {await client.query('ROLLBACK');return false;}
    if(!decision.lamports) {await client.query('ROLLBACK');return true;}
    reserved=(await client.query(sqlReserveCuratorGas,[owner.toBase58(),decision.lamports])).rows[0].id;
    await client.query('COMMIT');
    const latest=await conn.getLatestBlockhash();
    const tx=new Transaction({feePayer:keeper,...latest}).add(SystemProgram.transfer({fromPubkey:keeper,toPubkey:owner,lamports:decision.lamports}));
    signTransaction(tx);
    const wire=tx.serialize();
    submitted=true;
    const signature=await conn.sendRawTransaction(wire);
    const confirmation=await conn.confirmTransaction({...latest,signature},'confirmed');
    if(confirmation.value.err) {submitted=false;throw new Error('top-up failed');}
    await client.query(sqlRecordCuratorGas,[reserved,signature]);
    return true;
  } catch {
    await client.query('ROLLBACK').catch(()=>{});
    if(reserved&&!submitted) await client.query(sqlReleaseCuratorGas,[reserved]).catch(()=>{});
    return false;
  } finally {client.release();}
}
