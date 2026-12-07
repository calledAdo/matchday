// Pure guard logic for the devnet curator SOL top-up. No I/O here.
export const CURATOR_TOPUP_MAX_SOL = 0.05;
export const CURATOR_TOPUPS_PER_DAY = 3;
export const TOPUP_BUFFER_LAMPORTS = 10_000_000;

export type TopUpDecision = { ok: true; lamports: number } | { ok: false; reason: string };

export function curatorTopUp(i: { isDevnet: boolean; walletLamports: number; neededLamports: number; keeperLamports: number; usedToday: number }): TopUpDecision {
  if (!i.isDevnet) return { ok: false, reason: "not devnet" };
  const shortfall = i.neededLamports + TOPUP_BUFFER_LAMPORTS - i.walletLamports;
  if (shortfall <= 0) return { ok: true, lamports: 0 };
  const lamports = shortfall;
  if (lamports > CURATOR_TOPUP_MAX_SOL * 1e9) return { ok: false, reason: "too large" };
  if (i.usedToday >= CURATOR_TOPUPS_PER_DAY) return { ok: false, reason: "daily limit" };
  if (i.keeperLamports < 1e9 + lamports) return { ok: false, reason: "keeper low" };
  return { ok: true, lamports };
}
