import {expect,it} from 'vitest';
import {readdirSync,readFileSync} from 'node:fs';
import path from 'node:path';
import {networkProfile} from './network';
it('requires a mainnet deployment and disables devnet funding',()=>{
  expect(()=>networkProfile({NETWORK:'mainnet'})).toThrow('PROGRAM_ID');
  expect(()=>networkProfile({NETWORK:'other'})).toThrow('NETWORK');
  expect(networkProfile({NETWORK:'mainnet',PROGRAM_ID:'custom'})).toMatchObject({faucet:false,gasDrip:false,playMoney:false,programId:'custom',currency:'USDC',explorerCluster:''});
  expect(networkProfile({NEXT_PUBLIC_NETWORK:'devnet',SOLANA_RPC_URL:'custom'})).toMatchObject({faucet:true,rpcUrl:'custom'});
});
it('keeps deployment literals in the profile',()=>{
  const dev=networkProfile({});
  const needles=[dev.programId,dev.usdcMint,'cluster='+'devnet'];
  const walk=(dir:string):string[]=>readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
    const full=path.join(dir,entry.name);
    if(entry.isDirectory()) return entry.name==='node_modules'||entry.name.startsWith('.')?[]:walk(full);
    return /\.(ts|tsx)$/.test(entry.name)&&!entry.name.endsWith('network.ts')?[full]:[];
  });
  const offenders=['apps','packages'].flatMap(dir => walk(path.resolve(import.meta.dirname, '../../..', dir))).filter(file=>needles.some(needle=>readFileSync(file,'utf8').includes(needle)));
  expect(offenders).toEqual([]);
});
