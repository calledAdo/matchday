// Usage: pnpm tsx scripts/settle.ts --gw 14 [--dry-run] [--window 7200] [--only <specId>]
//        [--skip-txline <fixtureId>] [--void <specId>]
// Runs both settlement phases idempotently (safe every 10 min). gw14 real markets: use --dry-run until instructed.
import { connection } from "@matchday/chain/client";
import { keeperClient } from "../src/keeper/keeper";
import { DEFAULT_WINDOW_SECS } from "../src/settlement/settle/engine";
import { runSettlement } from "../src/settlement/settle/run";

const arg = (n: string) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : undefined; };
const all = (n: string) => process.argv.flatMap((a, i) => (a === `--${n}` ? [process.argv[i + 1]] : []));

async function main() {
  const gw = Number(arg("gw"));
  if (!Number.isInteger(gw) || gw < 1) throw new Error("usage: settle.ts --gw <n> [--dry-run] [--window secs] [--only specId] [--skip-txline id] [--void specId]");
  if (process.argv.includes("--registry")) throw new Error("File registries are no longer supported");
  const { client, publicKey, conn } = keeperClient(connection());
  const rows = await runSettlement({
    gw, dryRun: process.argv.includes("--dry-run"), windowSecs: Number(arg("window") ?? DEFAULT_WINDOW_SECS),
    only: arg("only"), voidSpec: arg("void"), skipTxline: new Set(all("skip-txline").map(Number)), conn, keeper: publicKey, client,
  });
  if (rows.length === 0) return;
  console.log(`\nSettlement GW${gw} (${process.argv.includes("--dry-run") ? "DRY RUN" : "LIVE"}) registry=Postgres`);
  console.table(rows.map((r) => ({ spec: r.specId, "data ready?": r.dataReady, "txline proven?": r.txline, outcome: r.outcome, phase: r.phase, eta: r.eta, action: r.action })));
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
