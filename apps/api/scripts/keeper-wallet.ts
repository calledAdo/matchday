// Usage: pnpm tsx scripts/keeper-wallet.ts
// Creates .secrets/keeper.json if missing, prints pubkey + balances, claims the mUSDC faucet when low.
import { solBalance, usdcBalance } from "@matchday/chain/balances";
import { connection } from "@matchday/chain/client";
import { FAUCET_URL, MIN_SOL_PER_MARKET } from "@matchday/chain/config";
import { KEEPER_PATH, ensureKeeperAddress } from "../src/keeper/keeper";

const MIN_USDC = 1600; // 6 global markets x 250 mUSDC + headroom

async function claimFaucet(wallet: string): Promise<void> {
  const res = await fetch(FAUCET_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ wallet }),
  });
  const body = (await res.json().catch(() => ({}))) as { ok?: boolean; signature?: string; amount?: number; sol?: number; error?: string };
  if (res.status === 429) {
    const wait = res.headers.get("retry-after");
    const at = wait && Number(wait) > 0 ? new Date(Date.now() + Number(wait) * 1000).toISOString() : "unknown";
    console.log(`faucet rate-limited (429). Next claim possible at ${at} (Retry-After: ${wait ?? "unknown"}). ${body.error ?? ""}`);
    return;
  }
  if (!res.ok) {
    console.log(`faucet error ${res.status}: ${body.error ?? "unknown"}`);
    return;
  }
  console.log(`faucet ok: +${body.amount} mUSDC, +${body.sol ?? 0} SOL (tx ${body.signature})`);
  if (body.signature) await connection().confirmTransaction(body.signature, "confirmed");
}

async function main() {
  const { publicKey, created } = ensureKeeperAddress();
  const pk = publicKey;
  console.log(created ? `created ${KEEPER_PATH} (gitignored; secret key is never printed)` : `using ${KEEPER_PATH}`);
  console.log(`keeper pubkey: ${pk.toBase58()}`);
  const conn = connection();

  let sol = await solBalance(conn, pk);
  let usdc = await usdcBalance(conn, pk);
  console.log(`balances: ${sol.toFixed(4)} SOL, ${usdc} mUSDC`);

  if (usdc < MIN_USDC) {
    console.log(`mUSDC < ${MIN_USDC}: claiming faucet...`);
    await claimFaucet(pk.toBase58());
    sol = await solBalance(conn, pk);
    usdc = await usdcBalance(conn, pk);
    console.log(`balances: ${sol.toFixed(4)} SOL, ${usdc} mUSDC`);
  }

  if (sol < MIN_SOL_PER_MARKET) {
    console.log(
      `\nNOT ENOUGH SOL: ${sol.toFixed(4)} SOL, need about ${MIN_SOL_PER_MARKET} SOL per market (e.g. 0.5 SOL for ~6 markets + smoke test).\n` +
        `Get devnet SOL (not looping on airdrops):\n` +
        `  solana airdrop 2 ${pk.toBase58()} --url devnet\n` +
        `  or https://faucet.solana.com (paste ${pk.toBase58()})\n` +
        `  or ask the organisers.`,
    );
    process.exitCode = 2;
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
