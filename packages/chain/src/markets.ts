import { PublicKey } from "@solana/web3.js";
import type { PmAmmClient } from "@pm-amm/sdk";
import { fetchMarkets, marketState } from "./pm-amm-helpers";

import type { MarketLiveState } from '@matchday/core/app/types';
export type { MarketLiveState } from '@matchday/core/app/types';
/** Batched read: one RPC call for all PDAs. */
export async function fetchMarketStates(client: PmAmmClient, pdas: (string | PublicKey)[]): Promise<MarketLiveState[]> {
  if (pdas.length === 0) return [];
  const keys = pdas.map((p) => (typeof p === "string" ? new PublicKey(p) : p));
  const accounts = await fetchMarkets(client, keys);
  return accounts.map((m, i) => {
    const pda = keys[i].toBase58();
    if (!m) return { pda, priceYes: null, endTs: null, resolved: false, winningSide: null };
    const s = marketState(m);
    return { pda, priceYes: s.price, endTs: m.endTs.toNumber(), resolved: s.resolved, winningSide: s.winner };
  });
}
