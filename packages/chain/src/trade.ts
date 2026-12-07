// Typed wrappers so callers cannot mix human-USDC and raw units: everything here takes HUMAN units
// (SDK `send.swap` wants RAW, `send.createMarket` wants HUMAN; we convert in one place).
import { PublicKey } from "@solana/web3.js";
import type { PmAmmClient, SwapDirection } from "@pm-amm/sdk";
import { MAX_NAME_BYTES, MIN_SEND_DURATION_SECS } from "./config";
import { minOutput, quoteSwap } from "./pm-amm-helpers";
import { usdcToRaw } from "./units";

const byteLen = (s: string) => new TextEncoder().encode(s).length;

export interface CreateMarketArgs {
  name: string;
  durationSecs: number;
  initialPriceBps: number;
  /** HUMAN mUSDC */
  seedUsdc: number;
}

export async function createMarket(client: PmAmmClient, a: CreateMarketArgs) {
  if (byteLen(a.name) < 1 || byteLen(a.name) > MAX_NAME_BYTES) throw new Error(`market name must be 1..${MAX_NAME_BYTES} bytes`);
  if (a.durationSecs < MIN_SEND_DURATION_SECS) throw new Error(`durationSecs must be >= ${MIN_SEND_DURATION_SECS} (on-chain minimum 300 + safety margin)`);
  if (!Number.isInteger(a.initialPriceBps) || a.initialPriceBps < 100 || a.initialPriceBps > 9900) throw new Error("initialPriceBps must be an integer in 100..9900");
  return client.send.createMarket({ name: a.name, durationSecs: Math.floor(a.durationSecs), initialPriceBps: a.initialPriceBps, depositUsdc: a.seedUsdc });
}

/** Buy YES or NO with `usdc` HUMAN mUSDC, using an exact quote and slippage bound. */
export async function buyOutcome(client: PmAmmClient, marketPda: string, side: "yes" | "no", usdc: number, slippageBps = 100) {
  const market = new PublicKey(marketPda);
  const account = await client.fetchMarket(market);
  if (!account) throw new Error(`market not found: ${marketPda}`);
  const direction: SwapDirection = side === "yes" ? "usdcToYes" : "usdcToNo";
  const rawIn = usdcToRaw(usdc);
  const quote = quoteSwap(account, direction, Number(rawIn));
  const minOut = minOutput(quote, slippageBps);
  const signature = await client.send.swap(market, direction, Number(rawIn), minOut);
  return { signature, quote, minOut };
}
