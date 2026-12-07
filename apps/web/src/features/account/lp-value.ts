import { i80f48ToNumber } from '@pm-amm/sdk/math';

type Fixed = Parameters<typeof i80f48ToNumber>[0];

export function lpOwnership(rawShares: Fixed, rawTotal: Fixed) {
  const shares = i80f48ToNumber(rawShares);
  const total = i80f48ToNumber(rawTotal);
  return { shares, fraction: total > 0 ? shares / total : 0 };
}

export function lpTokens(ownership: ReturnType<typeof lpOwnership>, scaledReserve: number, pendingPerShare: Fixed, excess: number) {
  const pending = Math.floor(i80f48ToNumber(pendingPerShare) * ownership.shares) + excess;
  return { pending, total: pending + Math.floor(scaledReserve * ownership.fraction) };
}

export function redeemableValue(yes: number, no: number, price: number, vault: number) {
  return Math.min(vault, yes * price + no * (1 - price)) / 1e6;
}
