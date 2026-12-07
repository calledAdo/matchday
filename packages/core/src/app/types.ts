import type { RegistryEntry } from '../markets/registry-types';

export interface MarketLiveState {
  pda: string;
  /** YES probability 0..1 (1 or 0 once resolved). null if the account was not found. */
  priceYes: number | null;
  endTs: number | null;
  resolved: boolean;
  winningSide: "yes" | "no" | null;
}

export interface SubjectInfo {
  id: number;
  type: "player" | "entry";
  name: string;
  /** live FPL points (players) or live net points (managers); null when unknown */
  points: number | null;
  minutes: number | null;
}

export interface MarketItem extends RegistryEntry {
  gw: number;
  line: number | null;
  live: MarketLiveState | null;
  subjects: SubjectInfo[];
}

export interface MarketsPayload {
  gw: number | "all";
  markets: MarketItem[];
  fetchedAt: string;
  stale?: boolean;
}

