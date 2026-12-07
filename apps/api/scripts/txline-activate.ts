// One-time: free-tier TxLINE subscribe + activation with the keeper wallet (devnet SOL fees only, no TxL).
// Usage: pnpm tsx scripts/txline-activate.ts
import { connection } from "@matchday/chain/client";
import { explorerTx } from '@matchday/chain/config';
import { keeperAddress } from "../src/keeper/keeper";
import { loadCreds, subscribeAndActivate } from "../src/settlement/txline/auth";

async function main() {
  const existing = loadCreds();
  if (existing) return console.log(`already activated at ${existing.activatedAt} (tx ${existing.subscribeTx})`);
  const keeper = keeperAddress();
  const conn = connection();
  const before = await conn.getBalance(keeper);
  const c = await subscribeAndActivate(conn, keeper, process.argv[2]); // optional: reuse an already-sent subscribe tx
  const after = await conn.getBalance(keeper);
  console.log(`activated. subscribe tx: ${explorerTx(c.subscribeTx)}`);
  console.log(`SOL spent: ${((before - after) / 1e9).toFixed(5)}`);
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
