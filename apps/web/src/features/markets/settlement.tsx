"use client";
import { explorerTx } from "@matchday/chain/config";
import { formatCountdown } from "@matchday/core/app/gw-state";
import { marketLabels } from "@matchday/core/app/market-meta";
import type { MarketItem } from "@matchday/core/app/types";


interface TxlineProof {
  proven?: boolean;
  why?: string;
  fixtures?: { fplFixtureId: number; txFixtureId: number | null; finalised: boolean; seq?: number; ok: boolean; skipped?: boolean; fixtureProof?: { validated: boolean } | null }[];
}

const snapshotHref = (file: string) => {
  const m = /gw(\d+)[\\/]([^\\/]+\.json)$/.exec(file);
  return m ? `/api/snapshots/${m[1]}/${m[2]}` : null;
};

/** One-line status used on cards: "Settling · result: YES proposed · final in 1h 12m". */
export function settlementLine(m: MarketItem, nowMs: number): string | null {
  const labels = marketLabels(m.kind, m.question, m.gw,m.matchup);
  if (m.resolved) return null;
  if (m.disputed) return "Under review";
  if (!m.proposal) return null;
  const left = Date.parse(m.proposal.finalAt) - nowMs;
  const side = m.proposal.side === "yes" ? labels.yes : labels.no;
  return `Settling · result: ${side} proposed · ${left > 0 ? `final in ${formatCountdown(left)}` : "finalizing"}`;
}

/** Full settlement panel for the market page. */
export function SettlementPanel({ m, nowMs }: { m: MarketItem; nowMs: number }) {
  const labels = marketLabels(m.kind, m.question, m.gw,m.matchup);
  const p = m.proposal;
  const final=!!m.resolved||!!m.live?.resolved;
  const progress=final?4:p?3:0;
  const steps=<div className="settlement-steps">{["Bonus confirmed","Result proposed","Review window","Final"].map((label,index)=><span className={index<progress?"done":""} key={label}>{label}</span>)}</div>;
  if (!p && !final && !m.disputed) return <section className="settlement-panel"><h2>From final whistle to final result</h2>{steps}<p className="muted">{labels.rules.split(" Settles after")[0]} After full time, Matchday publishes the evidence. Curators never settle their own matchups.</p></section>;
  const tx = (p?.txline ?? {}) as TxlineProof;
  const proven = tx.fixtures?.filter((f) => f.ok && !f.skipped).length ?? 0;
  const snap = p ? snapshotHref(p.snapshotFile) : null;
  return (
    <section className="settlement-panel" aria-label="Settlement">
      <h2 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">From final whistle to final result</h2>{steps}
      {m.resolved ? (
        <p className="text-sm">Settled: <b>{m.resolved.side === "yes" ? labels.yes : labels.no}</b> won. <a className="underline" target="_blank" rel="noreferrer" href={explorerTx(m.resolved.txSig)}>View resolution on Solscan</a></p>
      ) : m.disputed ? (
        <p className="text-sm text-warn">This market is under manual review: {m.disputed.reason}</p>
      ) : (
        <p className="text-sm">{settlementLine(m, nowMs)}</p>
      )}
      {p && (
        <div className="mt-3 space-y-2 text-sm">
          <details className="rounded-xl bg-bg p-3" open={final}>
            <summary>Read the evidence</summary>
            <ul className="mt-1 space-y-0.5">
              {Object.entries(p.evidence).map(([k, v]) => <li key={k} className="flex justify-between gap-3"><span className="text-muted">{k.replace(/^a_(?=player_)/,`${labels.yes} · `).replace(/^b_(?=player_)/,`${labels.no} · `).replace("team_a_total",`${labels.yes} total`).replace("team_b_total",`${labels.no} total`).replace(/player_(\d+)/g,(_,id)=>m.subjects.find(subject=>subject.id===Number(id))?.name??"Player").replace(/_/g," ")}</span><span className="num text-right">{k==="rule"?labels.rules:String(v)}</span></li>)}
            </ul>
          </details>
          <div className="rounded-xl bg-bg p-3">
            <div className="text-xs uppercase tracking-wide text-muted">Match results check (TxLINE)</div>
            <p className="mt-1">{tx.proven ? `${proven} of ${tx.fixtures?.length ?? 0} matches confirmed finished, scores match, fixture records validated on-chain.` : "Not yet confirmed."}</p>
            {tx.fixtures?.[0]?.seq !== undefined && <p className="mt-1 text-xs text-muted">Final-whistle record seq {tx.fixtures.filter((f) => f.seq !== undefined).map((f) => f.seq).join(", ")}</p>}
          </div>
          <p className="text-xs text-muted">
            Anyone can dispute during the window. Data snapshot{" "}
            {snap ? <a className="underline" target="_blank" rel="noreferrer" href={snap}>(open JSON)</a> : null}
            <span className="num ml-1 break-all">sha256 {p.snapshotSha256.slice(0, 16)}…</span>
          </p>
        </div>
      )}

    </section>
  );
}
