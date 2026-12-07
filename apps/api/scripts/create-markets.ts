// Usage: pnpm tsx scripts/create-markets.ts --gw <n> --circle global
//        [--seed <usdc>] [--dry-run] [--only <specId>]
import { PublicKey } from "@solana/web3.js";
import { solBalance, usdcBalance } from "@matchday/chain/balances";
import { chainNow } from "@matchday/chain/clock";
import { connection } from "@matchday/chain/client";
import { DEFAULT_SEED_USDC, MIN_SEND_DURATION_SECS, MIN_SOL_PER_MARKET, explorerTx } from "@matchday/chain/config";
import { keeperClient, keeperExists, keeperAddress } from "../src/keeper/keeper";
import { createMarket } from "@matchday/chain/trade";
import { loadGlobalSpecs } from "../src/services/markets/load";
import { appendEntry, readRegistry } from "../src/db/queries/markets";
import type { MarketSpec } from "@matchday/core/markets/types";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const flag = (name: string) => process.argv.includes(`--${name}`);
function intArg(name: string): number | undefined {
  const v = arg(name);
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new Error(`--${name} must be a positive integer`);
  return n;
}

function printSpecs(rows: { spec: MarketSpec; durationSecs: number; note?: string }[]) {
  console.table(
    rows.map(({ spec, durationSecs, note }) => ({
      specId: spec.id,
      question: spec.question,
      bps: spec.initialPriceBps,
      line: spec.line ?? "",
      endTs: new Date(spec.endTs * 1000).toISOString(),
      durationSecs,
      note: note ?? "",
    })),
  );
}

async function main() {
  const gw = intArg("gw");
  const circle = arg("circle");
  if (!gw || circle !== "global") {
    throw new Error("usage: create-markets.ts --gw <n> --circle global [--seed <usdc>] [--dry-run] [--only <specId>]");
  }
  const dryRun = flag("dry-run");
  const only = arg("only");
  const seed = arg("seed") !== undefined ? Number(arg("seed")) : DEFAULT_SEED_USDC[circle];
  if (!(seed > 0)) throw new Error("--seed must be > 0");

  let specs = (await loadGlobalSpecs(gw)).specs;
  if (only) specs = specs.filter((s) => s.id === only);

  const registered = new Set((await readRegistry(gw)).map(entry => entry.specId));
  const fresh = specs.filter(spec => !registered.has(spec.id));
  const existing = specs.filter(spec => registered.has(spec.id));
  const now = await chainNow(connection());
  const rows = fresh.map((spec) => {
    const durationSecs = spec.endTs - now;
    return { spec, durationSecs, note: durationSecs < MIN_SEND_DURATION_SECS ? `SKIP: duration < ${MIN_SEND_DURATION_SECS}s` : "" };
  });
  const creatable = rows.filter((r) => !r.note);

  console.log(`GW${gw} ${circle}: ${specs.length} specs, ${existing.length} already in registry, ${fresh.length} new, ${creatable.length} creatable. Seed ${seed} mUSDC each.`);
  printSpecs(rows);
  if (existing.length) console.log(`already registered (skipped): ${existing.map((s) => s.id).join(", ")}`);

  if (dryRun) {
    console.log(`\n--dry-run: nothing sent. Would spend ${creatable.length * seed} mUSDC and about ${(creatable.length * MIN_SOL_PER_MARKET).toFixed(2)} SOL.`);
    if (keeperExists()) {
      const conn = connection();
      const pk = keeperAddress();
      console.log(`keeper ${pk.toBase58()}: ${(await solBalance(conn, pk)).toFixed(4)} SOL, ${await usdcBalance(conn, pk)} mUSDC`);
    }
    return;
  }
  if (creatable.length === 0) return console.log("nothing to create.");

  const { client, publicKey, conn } = keeperClient();
  const sol = await solBalance(conn, publicKey);
  const usdc = await usdcBalance(conn, publicKey);
  if (sol < creatable.length * MIN_SOL_PER_MARKET || usdc < creatable.length * seed) {
    console.log(`Not enough funds: have ${sol.toFixed(3)} SOL / ${usdc} mUSDC, need ~${(creatable.length * MIN_SOL_PER_MARKET).toFixed(2)} SOL / ${creatable.length * seed} mUSDC. Run scripts/keeper-wallet.ts.`);
    process.exitCode = 2;
    return;
  }

  for (const { spec } of creatable) {
    const durationSecs = spec.endTs - (await chainNow(conn));
    if (durationSecs < MIN_SEND_DURATION_SECS) {
      console.log(`skip ${spec.id}: too close to its end`);
      continue;
    }
    const res = await createMarket(client, { name: spec.question, durationSecs, initialPriceBps: spec.initialPriceBps, seedUsdc: seed });
    const onChain = await client.fetchMarket(new PublicKey(res.marketPda));
    await appendEntry(gw, {
      specId: spec.id,
      marketId: res.marketId,
      marketPda: res.marketPda,
      question: spec.question,
      kind: spec.kind,
      circle: spec.circle,
      ...(spec.leagueId !== undefined ? { leagueId: spec.leagueId } : {}),
      initialPriceBps: spec.initialPriceBps,
      endTs: spec.endTs,
      ...(onChain ? { endTsOnChain: onChain.endTs.toNumber() } : {}),
      seedUsdc: seed,
      createdAt: new Date().toISOString(),
      txSig: res.signature,
    });
    console.log(`created ${spec.id} -> market ${res.marketId} ${res.marketPda}\n  ${explorerTx(res.signature)}`);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
