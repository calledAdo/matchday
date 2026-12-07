// Local trade log (cost basis for P&L). Browser only; every access is guarded.
import type { Trade } from "@matchday/core/app/positions";

const KEY = "matchday.trades";

export function readTrades(): Trade[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]") as Trade[];
  } catch {
    return [];
  }
}

export function addTrade(t: Trade): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([...readTrades(), t].slice(-500)));
  } catch {}
}
