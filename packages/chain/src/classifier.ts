import bs58 from 'bs58';
import idl from '@pm-amm/sdk/idl/pm_amm.json';
import { network } from './network';
import { formatUsdc } from './units';

type Balance = { accountIndex:number; uiTokenAmount:{amount:string; decimals:number} };
export interface RawTransaction {
  slot:number; blockTime:number; transaction:{ signatures:string[]; message:{accountKeys:string[]; instructions:{programIdIndex:number;accounts:number[];data:string}[]} };
  meta:{err:unknown;loadedAddresses?:{writable:string[];readonly:string[]};preTokenBalances:Balance[];postTokenBalances:Balance[]};
}
export function classify(tx:RawTransaction, market:string) {
  if (tx.meta.err) return [];
  const keys = [...tx.transaction.message.accountKeys,...(tx.meta.loadedAddresses?.writable ?? []),...(tx.meta.loadedAddresses?.readonly ?? [])];
  return tx.transaction.message.instructions.flatMap(ix => {
    if (keys[ix.programIdIndex] !== network.programId) return [];
    const bytes = Buffer.from(bs58.decode(ix.data));
    const spec = idl.instructions.find(item => bytes.subarray(0,8).equals(Buffer.from(item.discriminator)));
    if (!spec || !['swap','deposit_liquidity','withdraw_liquidity'].includes(spec.name)) return [];
    const index = (name:string) => ix.accounts[spec.accounts.findIndex(account => account.name === name)];
    if (keys[index('market')] !== market || keys[index('collateral_mint')] !== network.usdcMint) return [];
    const rawDelta = (name:string) => {
      const before = tx.meta.preTokenBalances.find(row => row.accountIndex === index(name));
      const after = tx.meta.postTokenBalances.find(row => row.accountIndex === index(name));
      return BigInt(after?.uiTokenAmount.amount ?? '0') - BigInt(before?.uiTokenAmount.amount ?? '0');
    };
    const delta=(name:string)=>Number(formatUsdc(rawDelta(name)));
    const wallet = keys[index('signer')];
    const usdc = Math.abs(delta('user_collateral'));
    const direction = bytes[8];
    const side = direction % 2 === 0 ? 'yes' : 'no';
    const trade = spec.name === 'swap';
    // directions 4/5 are YES<->NO conversions: no USDC, no fee, no price signal. Position balances come from chain.
    if (trade && direction > 3) return [];
    const withdraw = spec.name === 'withdraw_liquidity';
    const shares = trade ? Math.abs(delta(`user_${side}`)) : withdraw ? Number(bytes.readBigUInt64LE(8) + (bytes.readBigUInt64LE(16)<<64n)) : null;
    return [{wallet,kind:trade ? 'trade' : withdraw ? 'withdraw' : 'deposit',side,direction:direction < 2 ? 'buy':'sell',
      shares, principalExact:formatUsdc(-rawDelta('user_collateral')), creatorExact:formatUsdc(rawDelta('creator_usdc')),usdc:withdraw ? 0 : usdc, feeCreator:trade ? delta('creator_usdc') : 0, feeDao:trade ? delta('dao_usdc') : 0}];
  });
}
