// Pure guard logic for the devnet gas drip. No I/O here, so it is fully unit-tested.
export const DEVNET_GENESIS_HASH = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
export const DRIP_SOL = 0.01; // fixed, never client-controlled
export const NEEDS_BELOW_SOL = 0.003;
export const KEEPER_MIN_SOL = 1;
export const MAX_WALLETS_PER_IP = 3;
export const IP_WINDOW_MS = 24 * 60 * 60 * 1000;

export type Decision = { ok: true } | { ok: false; reason: string; status: number };

export const isDevnet = (genesisHash: string) => genesisHash === DEVNET_GENESIS_HASH;

/** Rate limit: timestamps (ms) of earlier drips for this IP; wallets are distinct by construction. */
export function ipAllowed(history: number[], now: number): boolean {
  return history.filter((t) => now - t < IP_WINDOW_MS).length < MAX_WALLETS_PER_IP;
}

export interface EligibilityInput {
  isDevnet: boolean;
  walletIsKeeper: boolean;
  alreadyDripped: boolean;
  walletSol: number;
  keeperSol: number;
  /** true while this IP is under the per-24h limit */
  ipOk: boolean;
}

/** Order matters: the devnet guard comes first so nothing else runs against another cluster. */
export function checkEligibility(i: EligibilityInput): Decision {
  if (!i.isDevnet) return { ok: false, reason: "not devnet", status: 500 };
  if (i.walletIsKeeper) return { ok: false, reason: "invalid wallet", status: 400 };
  if (i.alreadyDripped) return { ok: false, reason: "This wallet already got its starter SOL.", status: 409 };
  if (i.walletSol >= NEEDS_BELOW_SOL) return { ok: false, reason: "Already funded.", status: 200 };
  if (!i.ipOk) return { ok: false, reason: "Limit reached for today. Try again tomorrow.", status: 429 };
  if (i.keeperSol < KEEPER_MIN_SOL) return { ok: false, reason: "Starter SOL is paused right now.", status: 503 };
  return { ok: true };
}
