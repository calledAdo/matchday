import { USDC_DECIMALS } from "./config";

const SCALE = 10n ** BigInt(USDC_DECIMALS);

/** Anything BN-like (has toString) is accepted so callers can pass SDK BN values. */
type RawLike = bigint | number | { toString(): string };

/** Human USDC ("12.5" or 12.5) -> raw 6-dp bigint. Rejects more than 6 decimals and negatives. */
export function usdcToRaw(human: number | string): bigint {
  const s = typeof human === "number" ? human.toFixed(USDC_DECIMALS + 3) : human.trim();
  const m = /^(\d+)(?:\.(\d+))?$/.exec(typeof human === "number" ? trimZeros(s) : s);
  if (!m) throw new Error(`invalid USDC amount: ${human}`);
  const frac = m[2] ?? "";
  if (frac.length > USDC_DECIMALS) throw new Error(`too many decimals (max ${USDC_DECIMALS}): ${human}`);
  return BigInt(m[1]) * SCALE + BigInt(frac.padEnd(USDC_DECIMALS, "0") || "0");
}

function trimZeros(s: string): string {
  return s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s;
}

/** Raw 6-dp (bigint / number / BN) -> human number (display only; may lose precision above 2^53 raw). */
export function rawToUsdc(raw: RawLike): number {
  const n = typeof raw === "bigint" ? raw : BigInt(raw.toString());
  const whole = n / SCALE;
  const frac = n % SCALE;
  return Number(whole) + Number(frac) / Number(SCALE);
}

/** Exact decimal string, e.g. 5_000_000n -> "5", 1_234_500n -> "1.2345". */
export function formatUsdc(raw: RawLike): string {
  const n = typeof raw === "bigint" ? raw : BigInt(raw.toString());
  const neg = n < 0n;
  const a = neg ? -n : n;
  const frac = (a % SCALE).toString().padStart(USDC_DECIMALS, "0").replace(/0+$/, "");
  return `${neg ? "-" : ""}${a / SCALE}${frac ? "." + frac : ""}`;
}
