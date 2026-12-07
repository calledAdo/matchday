import { signTransaction } from "../src/keeper/keeper";
import { config } from "../src/config";
import { PublicKey,Transaction } from '@solana/web3.js';
import { createAssociatedTokenAccountIdempotentInstruction,createTransferCheckedInstruction,getAssociatedTokenAddressSync } from '@solana/spl-token';
import { chainConnection } from '../src/services/publication';
import { keeperAddress } from '../src/keeper/keeper';
import { usdcMint } from '@matchday/chain/client';
import { usdcToRaw } from '@matchday/chain/units';
import { db } from '../src/db/pool';

try {
  if(!config.TREASURY) throw new Error('Set TREASURY to the multisig vault address');
  const destination=new PublicKey(config.TREASURY), amount=usdcToRaw(process.argv[2]??'');
  if(amount<=0n) throw new Error('Supply a positive USDC amount');
  const conn=await chainConnection(), keeper=keeperAddress(), mint=usdcMint();
  const ata=getAssociatedTokenAddressSync(mint,destination,true);
  const latest=await conn.getLatestBlockhash();
  const tx=new Transaction({feePayer:keeper,...latest}).add(createAssociatedTokenAccountIdempotentInstruction(keeper,ata,destination,mint),createTransferCheckedInstruction(getAssociatedTokenAddressSync(mint,keeper),mint,ata,keeper,amount,6));
  if(process.argv[3]==='--send') {
    signTransaction(tx);
    const signature=await conn.sendRawTransaction(tx.serialize());
    console.log(signature);
    if((await conn.confirmTransaction({...latest,signature},'finalized')).value.err) throw new Error('Sweep failed');
  } else console.log('Dry run',amount.toString(),'micro-units to',destination.toBase58());
} finally {await db.end();}
