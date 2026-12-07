import { Phi } from "./normal";

export const MIN_BPS = 100;
export const MAX_BPS = 9900;

/** Probability -> integer basis points clamped to the pm-AMM limits [100, 9900]. */
export function toBps(p: number): number {
  if (Number.isNaN(p)) throw new Error("toBps: NaN probability");
  return Math.min(MAX_BPS, Math.max(MIN_BPS, Math.round(p * 10000)));
}

/**
 * P(A scores strictly more than B). FPL points are integers so ties are possible; the market
 * resolves YES only if A > B. With D = A - B, P(D >= 1) ~ Phi((mu - 0.5) / sd) (continuity correction).
 */
export function probAOutscoresB(muA: number, sdA: number, muB: number, sdB: number): number {
  const sd = Math.sqrt(sdA * sdA + sdB * sdB);
  return Phi((muA - muB - 0.5) / sd);
}

/** P(X > line) for a half-point line, e.g. 52.5. */
export function probOverLine(mu: number, sd: number, line: number): number {
  return Phi((mu - line) / sd);
}

/** Nearest x.5 to mu, so the market opens near 50%. */
export function chooseLine(mu: number): number {
  return Math.floor(mu) + 0.5;
}
