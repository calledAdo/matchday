import nacl from 'tweetnacl';
import { PublicKey, Transaction } from '@solana/web3.js';

export function verifyCuratorWire(partial: Buffer, submitted: Buffer, owner: string) {
  const expected = Transaction.from(partial);
  const signature = submitted.subarray(1, 65);
  const unchanged = partial.length === submitted.length && partial[0] === submitted[0] &&
    partial.subarray(65).equals(submitted.subarray(65));
  if (!unchanged || expected.feePayer?.toBase58() !== owner ||
      !nacl.sign.detached.verify(expected.serializeMessage(), signature, new PublicKey(owner).toBytes()) ||
      !Transaction.from(submitted).verifySignatures()) {
    throw Object.assign(new Error('Invalid signed transaction'), {statusCode:400});
  }
  return submitted;
}
