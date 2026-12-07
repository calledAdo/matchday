import bs58 from 'bs58';
import type { Wallet } from '../shell/providers';
import { messageSigners } from '../wallet/solflare';

export async function signedHeaders(wallet:Wallet,action:'claim'|'profile'|'matchup'|'follow'|'unfollow',body:string) {
  const owner=wallet.publicKey?.toBase58();
  if (!owner) throw new Error('Connect your wallet first.');
  const timestamp=String(Date.now());
  const encoder=new TextEncoder();
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(body))),byte=>byte.toString(16).padStart(2,'0')).join('');
  const message=encoder.encode(`matchday:${action}:${digest}:${timestamp}`);
  let signature:Uint8Array;
  if (wallet.kind==='solflare') {
    const sign=wallet.client && messageSigners.get(wallet.client);
    if (!sign) throw new Error('Reconnect Solflare to sign.');
    signature=await sign(message);
  } else {
    const secret=wallet.exportKey();
    if (!secret) throw new Error('Play wallet unavailable.');
    const prefix=[48,46,2,1,0,48,5,6,3,43,101,112,4,34,4,32];
    const key=await crypto.subtle.importKey('pkcs8',new Uint8Array([...prefix,...bs58.decode(secret).slice(0,32)]),'Ed25519',false,['sign']);
    signature=new Uint8Array(await crypto.subtle.sign('Ed25519',key,message));
  }
  return {'x-wallet':owner,'x-timestamp':timestamp,'x-signature':bs58.encode(signature)};
}
