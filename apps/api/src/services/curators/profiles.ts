import { config } from "../../config";
import { createHash, createPublicKey, verify } from 'node:crypto';
import bs58 from 'bs58';
import { type Curator } from '@matchday/core/curators/types';

export type Profile = Curator & { owner: string; createdAt?: string };
export const canCurate = (address: string) => config.CURATORS_OPEN !== 'false' || Boolean(address && config.CURATOR_ALLOWLIST?.split(',').some(item => item.trim() === address));
export function signer(request: Request, action: string, body: string, now = Date.now()) {
  const owner = request.headers.get('x-wallet') ?? '';
  const timestamp = Number(request.headers.get('x-timestamp'));
  if (!Number.isSafeInteger(timestamp) || timestamp > now + 60000 || now - timestamp > 300000) return null;
  try {
    const raw = bs58.decode(owner);
    if (raw.length !== 32) return null;
    const key = createPublicKey({key:Buffer.concat([Buffer.from('302a300506032b6570032100','hex'),raw]),format:'der',type:'spki'});
    const digest = createHash('sha256').update(body).digest('hex');
    const message = Buffer.from(`matchday:${action}:${digest}:${timestamp}`);
    return verify(null,message,key,bs58.decode(request.headers.get('x-signature') ?? '')) ? owner : null;
  } catch { return null; }
}
