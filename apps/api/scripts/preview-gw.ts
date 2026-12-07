// Usage: pnpm preview:gw [--gw 14]
// Prints the markets that would be created for a gameweek, using live FPL data.
import {
  currentAndNextEvent,
  getBootstrap,
  getElementSummary,
  getFixtures,
} from "@matchday/fpl/index";
import type { ElementHistoryRow } from "@matchday/fpl/index";
import {
  generateGlobalMarkets,
  globalCandidateIds,
  type MarketSpec,
} from "@matchday/core/markets/index";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function intArg(name: string): number | undefined {
  const v = arg(name);
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new Error(`--${name} must be a positive integer`);
  return n;
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

function printTable(markets: MarketSpec[]) {
  const rows = markets.map((m) => ({
    kind: m.kind,
    question: m.question,
    "fair%": (m.fairProb * 100).toFixed(1),
    bps: m.initialPriceBps,
    line: m.line ?? "",
    opens: new Date(m.opensAt * 1000).toISOString(),
    endTs: new Date(m.endTs * 1000).toISOString(),
  }));
  console.table(rows);
}

async function main() {
  const now = new Date();
  const bootstrap = await getBootstrap();
  const { current, next } = currentAndNextEvent(bootstrap);
  const gw = intArg("gw") ?? next?.id ?? current?.id;
  if (!gw) throw new Error("could not determine a gameweek; pass --gw");
  const event = bootstrap.events.find((e) => e.id === gw);
  if (!event) throw new Error(`GW${gw} not found`);

  console.log(`Matchday preview for GW${gw}  (now ${now.toISOString()})`);
  console.log(`current=GW${current?.id ?? "-"} next=GW${next?.id ?? "-"} deadline=${event.deadline_time}\n`);

  const fixtures = await getFixtures(gw);

  const histories = new Map<number, ElementHistoryRow[]>();
  await mapLimit(globalCandidateIds(bootstrap, fixtures), 4, async (id) => {
    histories.set(id, (await getElementSummary(id)).history);
  });

  const globals = generateGlobalMarkets({ bootstrap, fixtures, gw, now, histories });
  console.log("== Global markets (open now) ==");
  printTable(globals);


}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
