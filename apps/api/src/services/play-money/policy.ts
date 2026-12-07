// Pure guard logic for the backup play-money faucet. Used only when the shared PREDICT faucet refuses.
export const PLAY_MONEY_USDC = 50; // fixed, never client-controlled
export const NEEDS_BELOW_USDC = 10;
export const KEEPER_RESERVE_USDC = 25; // keep a floor for house operations
export const KEEPER_MIN_SOL = 0.5;
export const MAX_WALLETS_PER_IP = 3;

export type Decision = { ok: true } | { ok: false; reason: string; status: number };

export interface PlayMoneyInput {
  isDevnet: boolean;
  walletIsKeeper: boolean;
  alreadyFunded: boolean;
  walletUsdc: number;
  keeperUsdc: number;
  keeperSol: number;
  /** true while this IP is under the per-24h limit */
  ipOk: boolean;
}

/** Order matters: the devnet guard comes first so nothing else runs against another cluster. */
export function checkPlayMoney(i: PlayMoneyInput): Decision {
  if (!i.isDevnet) return { ok: false, reason: "not devnet", status: 500 };
  if (i.walletIsKeeper) return { ok: false, reason: "invalid wallet", status: 400 };
  if (i.alreadyFunded) return { ok: false, reason: "This wallet already got its play money.", status: 409 };
  if (i.walletUsdc >= NEEDS_BELOW_USDC) return { ok: false, reason: "Already funded.", status: 200 };
  if (!i.ipOk) return { ok: false, reason: "Limit reached for today. Try again tomorrow.", status: 429 };
  if (i.keeperUsdc - PLAY_MONEY_USDC < KEEPER_RESERVE_USDC || i.keeperSol < KEEPER_MIN_SOL)
    return { ok: false, reason: "Play money is refilling. Try again in an hour.", status: 503 };
  return { ok: true };
}
