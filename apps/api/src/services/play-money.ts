import { createHash } from 'node:crypto';
import { PublicKey, Transaction, LAMPORTS_PER_SOL } from '@solana/web3.js';
import { createAssociatedTokenAccountIdempotentInstruction, createTransferCheckedInstruction, getAssociatedTokenAddressSync } from '@solana/spl-token';
import { connection, usdcMint } from '@matchday/chain/client';
import { usdcBalance } from '@matchday/chain/balances';
import { usdcToRaw } from '@matchday/chain/units';
import { db } from '../db/pool';
import { checkPlayMoney as sqlCheck, lockPlayMoney, recordPlayMoney, releasePlayMoney, reservePlayMoney } from '../db/queries/play_money_drips';
import { keeperAddress, keeperExists, signTransaction } from '../keeper/keeper';
import { isDevnet } from './gas/policy';
import { MAX_WALLETS_PER_IP, PLAY_MONEY_USDC, checkPlayMoney } from './play-money/policy';

/** Backup for the shared PREDICT faucet: sends a fixed mUSDC top-up from the keeper. Devnet only. */
export async function dripPlayMoney(wallet: string, address: string) {
  const fail = (reason: string, status: number) => ({ statusCode: status, body: { ok: false, error: reason, reason } });
  let recipient: PublicKey;
  try { recipient = new PublicKey(wallet); if (!PublicKey.isOnCurve(recipient.toBytes())) return fail('Invalid wallet', 400); } catch { return fail('Invalid wallet', 400); }
  const conn = connection();
  if (!isDevnet(await conn.getGenesisHash())) return fail('Wrong network', 503);
  if (!keeperExists()) return fail('Play money unavailable', 503);
  const keeper = keeperAddress();
  const mint = usdcMint();
  const [walletUsdc, keeperUsdc, keeperLamports] = await Promise.all([usdcBalance(conn, recipient), usdcBalance(conn, keeper), conn.getBalance(keeper)]);
  const ip = createHash('sha256').update(address).digest('hex');
  const amount = usdcToRaw(PLAY_MONEY_USDC);
  const client = await db.connect();
  let reserved = false;
  let submitted = false;
  try {
    await client.query('BEGIN');
    await client.query(lockPlayMoney);
    const { rows } = await client.query(sqlCheck, [wallet, ip]);
    const decision = checkPlayMoney({ isDevnet: true, walletIsKeeper: recipient.equals(keeper), alreadyFunded: rows[0].used, walletUsdc, keeperUsdc, keeperSol: keeperLamports / LAMPORTS_PER_SOL, ipOk: Number(rows[0].count) < MAX_WALLETS_PER_IP });
    if (!decision.ok) { await client.query('ROLLBACK'); return fail(decision.reason, decision.status); }
    await client.query(reservePlayMoney, [wallet, ip, amount.toString()]);
    await client.query('COMMIT');
    reserved = true;
    const from = getAssociatedTokenAddressSync(mint, keeper);
    const to = getAssociatedTokenAddressSync(mint, recipient);
    const latest = await conn.getLatestBlockhash();
    const tx = new Transaction({ feePayer: keeper, ...latest }).add(
      createAssociatedTokenAccountIdempotentInstruction(keeper, to, recipient, mint),
      createTransferCheckedInstruction(from, mint, to, keeper, amount, 6),
    );
    signTransaction(tx);
    const wire = tx.serialize();
    submitted = true;
    const signature = await conn.sendRawTransaction(wire);
    const confirmation = await conn.confirmTransaction({ ...latest, signature }, 'confirmed');
    if (confirmation.value.err) { await client.query(releasePlayMoney, [wallet]); return fail('Play money failed', 502); }
    await client.query(recordPlayMoney, [wallet, signature]);
    return { statusCode: 200, body: { ok: true, signature, amount: PLAY_MONEY_USDC } };
  } catch {
    if (reserved && !submitted) await client.query(releasePlayMoney, [wallet]).catch(() => {}); else await client.query('ROLLBACK').catch(() => {});
    return fail('Play money unavailable', 502);
  } finally { client.release(); }
}
