import { config } from "../src/config";
import { createHash } from 'node:crypto';
import { Keypair, PublicKey, Transaction } from '@solana/web3.js';
import { writeFileSync } from 'node:fs';
import bs58 from 'bs58';
import nacl from 'tweetnacl';
import { connection,readOnlyClient } from '@matchday/chain/client';
import { FAUCET_URL } from '@matchday/chain/config';
import { isDevnet } from '../src/services/gas/policy';
import { keeperAddress, fundTestWallet } from '../src/keeper/keeper';
import { getBootstrap } from '@matchday/fpl/client';

async function main(){
  if(!process.argv.includes('--send')) throw new Error('Pass --send to fund one devnet burner and publish one matchup');
  const conn=connection();
  if(!isDevnet(await conn.getGenesisHash())) throw new Error('Devnet required');
  const burner=Keypair.generate();
  // test-only devnet key, kept outside the repo so funds aren't stranded if a step fails
  if(config.TEST_KEY_OUT) writeFileSync(config.TEST_KEY_OUT,JSON.stringify([...burner.secretKey]),{mode:0o600});
  const owner=burner.publicKey.toBase58();
  console.log('Burner',owner);
  const api=config.API_URL;
  async function post(path:string,payload:object,action?:string){
    const body=JSON.stringify(payload), headers:Record<string,string>={'content-type':'application/json'};
    if(action){
      const timestamp=String(Date.now());
      const digest=createHash('sha256').update(body).digest('hex');
      Object.assign(headers,{'x-wallet':owner,'x-timestamp':timestamp,'x-signature':bs58.encode(nacl.sign.detached(Buffer.from(`matchday:${action}:${digest}:${timestamp}`),burner.secretKey))});
    }
    const response=await fetch(path,{method:'POST',headers,body});
    const result=await response.json();
    if(result.signature) console.log(path,result.signature);
    if(!response.ok) throw new Error(`${response.status} ${JSON.stringify(result)}`);
    return result;
  }
  const bootstrap=await getBootstrap();
  const gw=bootstrap.events.find(event=>event.is_next)?.id;
  if(!gw) throw new Error('Upcoming GW required');
  const profile=await post(`${api}/curators`,{name:`Test ${owner.slice(0,8)}`,avatar:'#4FB3FF',bio:'Devnet publication test'},'profile');
  const draft={gw,curatorId:profile.id,format:'duel',a:{name:'Home',color:'#4FB3FF',away:'#F4F6FF',players:[411]},b:{name:'Away',color:'#D92B2B',away:'#FF6A1F',players:[79]},seedUsdc:'25'};
  await post(`${api}/matchups/quote`,draft);
  const funding=await post(FAUCET_URL,{wallet:owner,role:'player'});
  await conn.confirmTransaction(funding.signature,'confirmed');
  if(await conn.getBalance(burner.publicKey)<60000000){
    // the public devnet SOL airdrop is gone (HTTP 410): fund the test curator from the keeper instead (devnet checked above)
    const signature=await fundTestWallet(conn,burner.publicKey);
    console.log('SOL from keeper',signature);
  }
  const prepared=await post(`${api}/matchups`,draft,'matchup');
  const tx=Transaction.from(Buffer.from(prepared.transaction,'base64'));
  tx.partialSign(burner);
  console.log('Publication signature',bs58.encode(tx.signature!));
  await post(`${api}/matchups/${prepared.id}/send`,{transaction:tx.serialize().toString('base64')});
  const client=readOnlyClient(conn), market=new PublicKey(prepared.marketPda);
  const account=await client.fetchMarket(market), lp=await client.fetchLpPosition(market,burner.publicKey);
  if(!account?.authority.equals(keeperAddress())||!lp?.owner.equals(burner.publicKey)||lp.collateralDeposited.toString()!=='25000000') throw new Error('Unexpected authority or opening position');
  console.log('Verified market',prepared.marketPda);
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
