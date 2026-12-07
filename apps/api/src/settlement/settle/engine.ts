// Pure phase decision for one market. All I/O (fetching, snapshots, txs) happens outside; this only decides.
import type { RegistryEntry } from "@matchday/core/markets/registry-types";

export const DEFAULT_WINDOW_SECS = 7200;

export type Phase =
  | { phase: "resolved" }
  | { phase: "disputed" }
  | { phase: "market_open"; etaTs: number }
  | { phase: "wait_data"; why: string }
  | { phase: "wait_txline"; why: string }
  | { phase: "propose" }
  | { phase: "window_open"; etaTs: number }
  | { phase: "finalize" };

export interface DecideInput {
  entry: Pick<RegistryEntry, "endTs" | "endTsOnChain" | "resolved" | "proposal" | "disputed">;
  nowSecs: number;
  windowSecs: number;
  dataReady: { ready: boolean; why: string };
  txlineProven: { proven: boolean; why: string };
}

export function decide(i: DecideInput): Phase {
  const { entry: e } = i;
  if (e.resolved) return { phase: "resolved" };
  if (e.disputed) return { phase: "disputed" };
  const end = e.endTsOnChain ?? e.endTs;
  if (i.nowSecs < end) return { phase: "market_open", etaTs: end };
  if (!e.proposal) {
    if (!i.dataReady.ready) return { phase: "wait_data", why: i.dataReady.why };
    if (!i.txlineProven.proven) return { phase: "wait_txline", why: i.txlineProven.why };
    return { phase: "propose" };
  }
  const finalAt = Math.floor(Date.parse(e.proposal.at) / 1000) + i.windowSecs;
  if (i.nowSecs < finalAt) return { phase: "window_open", etaTs: finalAt };
  // window elapsed: re-check guardrail + data before finalizing
  if (!i.dataReady.ready) return { phase: "wait_data", why: i.dataReady.why };
  if (!i.txlineProven.proven) return { phase: "wait_txline", why: i.txlineProven.why };
  return { phase: "finalize" };
}

/** At finalize: same outcome (side + evidence values) -> resolve; else replace the proposal and restart the window. */
export function sameOutcome(a: { side: string; evidence: Record<string, unknown> }, b: { side: string; evidence: Record<string, unknown> }): boolean {
  return a.side === b.side && JSON.stringify(sortKeys(a.evidence)) === JSON.stringify(sortKeys(b.evidence));
}

const sortKeys = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).sort(([x], [y]) => x.localeCompare(y)));
