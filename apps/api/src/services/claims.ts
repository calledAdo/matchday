import { walletAccruals as sqlWalletAccruals } from "../db/queries/fee_accruals";
import { reserve as sqlReserve } from "../db/queries/claim_attempts";
import { claimable as sqlClaimable, lockWallet as sqlLockWallet, byWalletAndId as sqlByWalletAndId, pending as sqlPending, prepare as sqlPrepare, finish as sqlFinish } from "../db/queries/payouts";
import { signTransaction } from "../keeper/keeper";
import { Transaction,PublicKey } from '@solana/web3.js';
import { createAssociatedTokenAccountIdempotentInstruction,createTransferCheckedInstruction,getAssociatedTokenAddressSync } from '@solana/spl-token';
import bs58 from 'bs58';
import { keeperAddress } from '../keeper/keeper';
import { usdcMint } from '@matchday/chain/client';
import { chainConnection } from './publication';
import { db } from '../db/pool';

const owedSql=sqlClaimable;

export async function walletEarnings(address:string) {
  const {rows}=await db.query(sqlWalletAccruals,[address]);
  return {accruals:rows,claimableMicro:(await db.query(owedSql,[address])).rows[0].owed};
}

export async function claimEarnings(address:string,id:string) {
  const client=await db.connect();
  try {
    await client.query('BEGIN');
    await client.query(sqlLockWallet,[address]);
    let payout=(await client.query(sqlByWalletAndId,[address,id])).rows[0];
    if(payout && payout.status!=='prepared') return {statusCode:200,body:{signature:payout.signature,status:payout.status}};
    const now=Date.now();
    const allowed=await client.query(sqlReserve,[address,now]);
    if(!allowed.rowCount) return ({statusCode:429,body:{error:'Try again in 30 seconds'}});
    if(!payout){
      const pending=(await client.query(sqlPending,[address])).rows[0];
      const amount=BigInt((await client.query(owedSql,[address])).rows[0].owed);
      if(pending || amount<1000000n){await client.query('COMMIT');return ({statusCode:409,body:{error:pending?'Claim in progress':'Minimum claim is 1 USDC',id:pending?.id}});}
      const conn=await chainConnection(), keeper=keeperAddress(), mint=usdcMint(), owner=new PublicKey(address);
      const destination=getAssociatedTokenAddressSync(mint,owner);
      const latest=await conn.getLatestBlockhash();
      const tx=new Transaction({feePayer:keeper,...latest}).add(createAssociatedTokenAccountIdempotentInstruction(keeper,destination,owner,mint),createTransferCheckedInstruction(getAssociatedTokenAddressSync(mint,keeper),mint,destination,keeper,amount,6));
      signTransaction(tx);
      payout=(await client.query(sqlPrepare,[id,address,amount.toString(),bs58.encode(tx.signature!),tx.serialize(),latest.lastValidBlockHeight])).rows[0];
    }
    await client.query('COMMIT');
    const conn=await chainConnection();
    const seen=(await conn.getSignatureStatuses([payout.signature],{searchTransactionHistory:true})).value[0];
    let status='prepared';
    if(seen?.confirmationStatus==='finalized') status=seen.err?'failed':'confirmed';
    else if(!seen && await conn.getBlockHeight('finalized')<=Number(payout.last_height)) {
      await conn.sendRawTransaction(payout.wire);
      const result=await conn.confirmTransaction({signature:payout.signature,blockhash:Transaction.from(payout.wire).recentBlockhash!,lastValidBlockHeight:Number(payout.last_height)},'finalized');
      status=result.value.err?'failed':'confirmed';
    } else if(!seen) {
      // blockhash expired and the transaction never landed: it can no longer land, so release the amount for a new claim
      status='expired';
    }
    await client.query(sqlFinish,[id,status]);
    return {statusCode:200,body:{signature:payout.signature,status}};
  } finally {await client.query('ROLLBACK');client.release();}
}

