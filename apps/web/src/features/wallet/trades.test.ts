import { afterEach, expect, it, vi } from "vitest";
import { recordTrade, walletTrades } from "./trades";

afterEach(() => vi.unstubAllGlobals());

it("keeps legacy burner costs and new trades separate by address", () => {
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value) });
  const trade = { marketPda: "market", specId: "match", side: "yes", action: "buy", usdc: 5, shares: 10, sig: "legacy", ts: 1 } as const;
  values.set("matchday.trades", JSON.stringify([trade]));
  recordTrade("external", { ...trade, sig: "new" });
  expect(walletTrades("external", "solflare").map(item => item.sig)).toEqual(["new"]);
  expect(walletTrades("original", "burner")).toEqual([trade]);
  expect(walletTrades("replacement", "burner")).toEqual([]);
});
