// P&L from a local trade log (average-cost method) and current positions.
export interface Trade {
  marketPda: string;
  specId: string;
  side: "yes" | "no";
  action: "buy" | "sell";
  /** mUSDC spent (buy) or received (sell), human units */
  usdc: number;
  /** shares bought or sold, human units */
  shares: number;
  sig: string;
  ts: number;
}

/** Average cost of the shares still held for one market side: remaining cost basis. */
export function costBasis(trades: Trade[], marketPda: string, side: "yes" | "no"): { cost: number; shares: number } {
  let cost = 0;
  let shares = 0;
  for (const t of trades) {
    if (t.marketPda !== marketPda || t.side !== side) continue;
    if (t.action === "buy") {
      cost += t.usdc;
      shares += t.shares;
    } else if (shares > 0) {
      const frac = Math.min(t.shares / shares, 1);
      cost -= cost * frac;
      shares -= Math.min(t.shares, shares);
    }
  }
  return { cost, shares };
}

export interface PositionValue {
  value: number;
  pnl: number | null;
  pnlPct: number | null;
}

/** Value at current price (YES pays priceYes, NO pays 1 - priceYes) and P&L vs remaining cost. */
export function valuePosition(heldShares: number, side: "yes" | "no", priceYes: number, cost: number | null, resolvedWinner?: "yes" | "no" | null, recordedShares = heldShares): PositionValue {
  const unit = resolvedWinner ? (resolvedWinner === side ? 1 : 0) : side === "yes" ? priceYes : 1 - priceYes;
  const value = heldShares * unit;
  if (Math.abs(heldShares-recordedShares) > 0.0000005 || cost === null || cost <= 0) return { value, pnl: null, pnlPct: null };
  return { value, pnl: value - cost, pnlPct: ((value - cost) / cost) * 100 };
}
