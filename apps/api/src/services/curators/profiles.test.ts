import { config } from '../../config';
import {afterEach,expect,it} from 'vitest';
import {generateKeyPairSync,sign,createHash} from 'node:crypto';
import bs58 from 'bs58';
import {canCurate,signer} from './profiles';
const previous = {...config};
afterEach(()=>Object.assign(config,previous));
it('defaults open and checks the allowlist in closed mode',()=>{
 config.CURATORS_OPEN=undefined;expect(canCurate('wallet')).toBe(true);
 config.CURATORS_OPEN='false';config.CURATOR_ALLOWLIST=' other, wallet ';
 expect(canCurate('wallet')).toBe(true);expect(canCurate('unknown')).toBe(false);expect(canCurate('')).toBe(false);
});
it('binds the request to its owner, action, exact body and timestamp',()=>{
 const {publicKey,privateKey}=generateKeyPairSync('ed25519');const owner=bs58.encode(publicKey.export({format:'der',type:'spki'}).subarray(-32));
 const body='{}';const now=Date.now();const digest=createHash('sha256').update(body).digest('hex');
 const signature=sign(null,Buffer.from(`matchday:profile:${digest}:${now}`),privateKey);
 const request=new Request('http://localhost',{headers:{'x-wallet':owner,'x-signature':bs58.encode(signature),'x-timestamp':String(now)}});
 expect(signer(request,'profile',body,now)).toBe(owner);expect(signer(request,'matchup',body,now)).toBeNull();
 expect(signer(request,'profile','[]',now)).toBeNull();expect(signer(request,'profile',body,now+300001)).toBeNull();
});
