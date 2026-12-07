import type { MatchupMeta } from "../curators/types";
import type { Circle, MarketKind } from "./types";

export interface RegistryEntry {
  specId: string;
  marketId: number;
  marketPda: string;
  question: string;
  kind: MarketKind;
  circle: Circle;
  leagueId?: number;
  initialPriceBps: number;
  /** Only for kind `curator_matchup`: the two teams (resolution is rebuilt from this). */
  matchup?: MatchupMeta;
  volume?: number;
  endTs: number;
  /** Real on-chain end (market account), read back after creation. */
  endTsOnChain?: number;
  seedUsdc: number;
  createdAt: string;
  txSig: string;
  /** Optimistic resolution: proposed after endTs once data is final + TxLINE guardrail passes. */
  proposal?: Proposal;
  /** Set by `settle --void`: skipped by automation, needs manual review. */
  disputed?: { at: string; reason: string };
  resolved?: { side: "yes" | "no"; txSig: string; at: string };
}

export interface Proposal {
  side: "yes" | "no";
  at: string;
  /** when the dispute window ends (ISO); the finalize phase resolves on-chain after this */
  finalAt: string;
  snapshotSha256: string;
  /** repo-relative path of the pinned FPL snapshot */
  snapshotFile: string;
  evidence: Record<string, number | string>;
  /** TxLINE guardrail result (see lib/txline/guardrail.ts) */
  txline: unknown;
  /** how many times the proposal was replaced because FPL data changed */
  revision: number;
}

