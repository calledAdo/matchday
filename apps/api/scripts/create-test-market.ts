import { connection } from "@matchday/chain/client";
import { explorerTx } from "@matchday/chain/config";
import { chainNow } from "@matchday/chain/clock";
import { keeperClient } from "../src/keeper/keeper";
import { createMarket } from "@matchday/chain/trade";
import { getBootstrap } from "@matchday/fpl/index";
import { appendEntry } from "../src/db/queries/markets";
import { buildQuestion } from "@matchday/core/markets/question";

const arg = (n: string) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : undefined; };

async function main() {
  const gw = Number(arg("gw"));
  const [a, b] = [Number(arg("a")), Number(arg("b"))];
  if (!gw || !a || !b || process.argv.includes("--registry")) throw new Error("usage: --gw N --a elementId --b elementId");
  const boot = await getBootstrap();
  const name = (id: number) => boot.elements.find((e) => e.id === id)?.web_name ?? `Player ${id}`;
  const [lo, hi] = a < b ? [a, b] : [b, a];
  const question = buildQuestion(`GW${gw}: {0} outscores {1}?`, [name(lo), name(hi)]);
  const { client, conn } = keeperClient(connection());
  const durationSecs = 360;
  const now = await chainNow(conn);
  const res = await createMarket(client, { name: question, durationSecs, initialPriceBps: 5000, seedUsdc: Number(arg("seed") ?? 10) });
  const onChain = await client.fetchMarket(new (await import("@solana/web3.js")).PublicKey(res.marketPda));
  await appendEntry(gw, {
    specId: `gw${gw}:clash:${lo}-${hi}`, marketId: res.marketId, marketPda: res.marketPda, question, kind: "captain_clash", circle: "global",
    initialPriceBps: 5000, endTs: now + durationSecs, endTsOnChain: onChain?.endTs.toNumber(), seedUsdc: Number(arg("seed") ?? 10), createdAt: new Date().toISOString(), txSig: res.signature,
  });
  console.log(`created throwaway market "${question}" -> ${res.marketPda}\n${explorerTx(res.signature)}\nends at ${new Date((onChain?.endTs.toNumber() ?? now + durationSecs) * 1000).toISOString()}`);
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
