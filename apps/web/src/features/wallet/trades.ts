import { readTrades } from "../../lib/tradelog";
import type { Trade } from "@matchday/core/app/positions";
import type { WalletKind } from "./wallet-prefs";

export function walletTrades(address: string, kind: WalletKind): Trade[] {
  try {
    const saved: Trade[] = JSON.parse(localStorage.getItem(`matchday.trades.${address}`) ?? "[]");
    if (kind !== "burner" || !readTrades().length) return saved;
    const ownerKey = "matchday.trades.legacyOwner";
    if (!localStorage.getItem(ownerKey)) localStorage.setItem(ownerKey, address);
    return localStorage.getItem(ownerKey) === address ? [...readTrades(), ...saved] : saved;
  } catch { return []; }
}

export function recordTrade(address: string, trade: Trade) {
  try {
    const trades = walletTrades(address, "solflare");
    localStorage.setItem(`matchday.trades.${address}`, JSON.stringify([...trades, trade].slice(-500)));
  } catch {}
}
