// End-to-end proof on devnet: create (360 s) -> quote + buy YES -> read price -> wait -> resolve YES -> claim.
// Throwaway market: NOT written to the registry. Usage: pnpm tsx scripts/smoke.ts
import { PublicKey } from "@solana/web3.js";
import { solBalance, usdcBalance } from "@matchday/chain/balances";
import { explorerAccount, explorerTx } from "@matchday/chain/config";
import { keeperClient } from "../src/keeper/keeper";
import { fetchMarketStates } from "@matchday/chain/markets";
import { buyOutcome, createMarket } from "@matchday/chain/trade";
import { formatUsdc } from "@matchday/chain/units";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function main() {
  const { client, publicKey, conn } = keeperClient();
  const me = publicKey;
  const bal = async (label: string) =>
    console.log(`[balance ${label}] ${(await solBalance(conn, me)).toFixed(4)} SOL, ${await usdcBalance(conn, me)} mUSDC`);

  console.log(`keeper ${me.toBase58()}`);
  await bal("start");

  const name = `Matchday smoke test ${Date.now()}`;
  const created = await createMarket(client, { name, durationSecs: 360, initialPriceBps: 5000, seedUsdc: 50 });
  const market = new PublicKey(created.marketPda);
  console.log(`1. created market ${created.marketId} "${name}"\n   pda ${created.marketPda}\n   ${explorerTx(created.signature)}\n   ${explorerAccount(created.marketPda)}`);

  const [before] = await fetchMarketStates(client, [created.marketPda]);
  console.log(`2. price before: YES ${((before.priceYes ?? NaN) * 100).toFixed(2)}%`);

  const buy = await buyOutcome(client, created.marketPda, "yes", 5);
  console.log(`3. bought YES with 5 mUSDC: quote out ${formatUsdc(BigInt(buy.quote.out))} YES (fee ${formatUsdc(BigInt(buy.quote.fee))}), minOut ${formatUsdc(BigInt(buy.minOut))}\n   ${explorerTx(buy.signature)}`);

  await sleep(1500);
  const [after] = await fetchMarketStates(client, [created.marketPda]);
  const pAfter = after.priceYes ?? NaN;
  console.log(`4. price after: YES ${(pAfter * 100).toFixed(2)}%  (${pAfter > 0.5 ? "OK, > 50%" : "UNEXPECTED, not > 50%"})`);
  if (!(pAfter > 0.5)) throw new Error("price did not move above 0.5 after buying YES");

  const acct = await client.fetchMarket(market);
  const endTs = acct!.endTs.toNumber();
  const waitMs = Math.max(endTs * 1000 - Date.now(), 0) + 3000;
  console.log(`5. waiting ${(waitMs / 1000).toFixed(0)}s for expiry (endTs ${new Date(endTs * 1000).toISOString()})...`);
  await sleep(waitMs);

  let resolveSig = "";
  for (let attempt = 1; attempt <= 20; attempt++) {
    try {
      resolveSig = await client.send.resolveMarket(market, "yes");
      break;
    } catch (e) {
      if (attempt === 20) throw e;
      console.log(`   resolve attempt ${attempt} failed (${(e instanceof Error ? e.message : String(e)).split("\n")[0]}), retrying in 5s (cluster clock may lag)`);
      await sleep(5000);
    }
  }
  console.log(`6. resolved YES\n   ${explorerTx(resolveSig)}`);

  await bal("before claim");
  const claimSig = await client.send.claimWinnings(market);
  console.log(`7. claimed winnings\n   ${explorerTx(claimSig)}`);
  await bal("after claim");
  const [fin] = await fetchMarketStates(client, [created.marketPda]);
  console.log(`final state: resolved=${fin.resolved} winner=${fin.winningSide} priceYes=${fin.priceYes}`);
  console.log("SMOKE TEST PASSED");
}

main().catch((e) => {
  console.error("SMOKE TEST FAILED:", e instanceof Error ? e.message : e);
  process.exit(1);
});
