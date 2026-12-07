import { expect,it } from 'vitest';
import { Keypair,SystemProgram,Transaction } from '@solana/web3.js';
import { verifyCuratorWire } from './wire';
it('accepts only the fee payer signature slot changing',()=>{
  const curator=Keypair.generate(), keeper=Keypair.generate();
  const tx=new Transaction({feePayer:curator.publicKey,recentBlockhash:Keypair.generate().publicKey.toBase58()}).add(SystemProgram.transfer({fromPubkey:keeper.publicKey,toPubkey:curator.publicKey,lamports:1}));
  tx.partialSign(keeper);
  const partial=tx.serialize({requireAllSignatures:false});
  tx.partialSign(curator);
  const signed=tx.serialize();
  expect(verifyCuratorWire(partial,signed,curator.publicKey.toBase58())).toEqual(signed);
  for(const index of [0,1,65,signed.length-1]) {const changed=Buffer.from(signed);changed[index]^=1;expect(()=>verifyCuratorWire(partial,changed,curator.publicKey.toBase58())).toThrow();}
  expect(()=>verifyCuratorWire(partial,Buffer.concat([signed,Buffer.alloc(1)]),curator.publicKey.toBase58())).toThrow();
});
