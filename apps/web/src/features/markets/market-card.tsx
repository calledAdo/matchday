"use client";
import Link from "next/link";
import { marketLabels } from "@matchday/core/app/market-meta";
import type { MarketItem } from "@matchday/core/app/types";
import { Chip, Pct, ProbBar } from "../shell/ui";
import { personalChip, type MyTeam } from "../shell/hooks";
import { settlementLine } from "./settlement";

export function LivePoints({ m }: { m: MarketItem }) {
  const subs = m.subjects.filter((s) => s.points !== null);
  if (subs.length === 0) return null;
  return (
    <div className="flex items-center gap-2 text-sm text-muted" aria-label="Live points">
      <span className="text-[11px] uppercase tracking-wide">live pts</span>
      {m.subjects.map((s, i) => (
        <span key={s.id} className="num text-text">
          {i > 0 && <span className="mx-1.5 text-muted">–</span>}
          {s.points ?? "·"}
        </span>
      ))}
    </div>
  );
}

export function MarketCard({ m, team, entryId, hero = false }: { m: MarketItem; team: MyTeam | null; entryId: number | null; hero?: boolean }) {
  const labels = marketLabels(m.kind, m.question, m.gw);
  const p = m.live?.priceYes ?? null;
  const resolved = m.live?.resolved;
  const chip = personalChip(m, team, entryId);
  const yesCents = p === null ? "--" : Math.round(p * 100);
  const noCents = p === null ? "--" : 100 - Math.round(p * 100);
  const closed = resolved || (m.live?.endTs ?? m.endTs) * 1000 < Date.now();
  const href = `/m/${encodeURIComponent(m.specId)}`;

  return (
    <article className={`rounded-2xl border bg-surface p-4 ${hero ? "border-yes/40 shadow-[0_0_40px_-12px_rgba(200,244,58,0.35)]" : "border-line"}`}>
      <Link href={href} className="block" aria-label={`Open market: ${labels.title}`}>
        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted">
          <span>{labels.tag} · GW{m.gw}</span>
          {resolved ? <Chip tone="accent">Settled · {m.live?.winningSide?.toUpperCase()}</Chip> : closed ? <Chip tone="warn">Settling</Chip> : null}
        </div>
        <h3 className="display mt-2 text-xl leading-tight">{labels.title}</h3>
        <div className="mt-3 flex items-end justify-between gap-3">
          <Pct value={p} className={`${hero ? "text-[56px]" : "text-[44px]"} leading-none text-text`} />
          <div className="pb-1 text-right text-xs text-muted">
            <div className="text-text">{labels.yes}</div>
            <div>{m.kind === "captain_clash" || m.kind === "league_matchup" ? "scores more" : "chance"}</div>
          </div>
        </div>
        <div className="mt-3"><ProbBar yes={p} /></div>
        {settlementLine(m, Date.now()) && <p className="mt-3 rounded-lg bg-warn/10 px-3 py-2 text-xs text-warn">{settlementLine(m, Date.now())}</p>}
        <div className="mt-3 flex min-h-5 items-center justify-between">
          <LivePoints m={m} />
          {chip && <Chip tone="accent">{chip}</Chip>}
        </div>
      </Link>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Link href={`${href}?side=yes`} aria-disabled={!!closed} className={`rounded-xl border border-yes/40 bg-yes/10 px-3 py-2.5 text-left active:scale-[0.98] ${closed ? "pointer-events-none opacity-50" : ""}`}>
          <div className="truncate text-xs text-muted">{labels.yes}</div>
          <div className="num text-lg text-yes">{yesCents}¢ <span className="text-[11px] font-medium text-muted">pays $1</span></div>
        </Link>
        <Link href={`${href}?side=no`} aria-disabled={!!closed} className={`rounded-xl border border-no/40 bg-no/10 px-3 py-2.5 text-left active:scale-[0.98] ${closed ? "pointer-events-none opacity-50" : ""}`}>
          <div className="truncate text-xs text-muted">{labels.no}</div>
          <div className="num text-lg text-no">{noCents}¢ <span className="text-[11px] font-medium text-muted">pays $1</span></div>
        </Link>
      </div>
    </article>
  );
}

export function CardSkeleton() {
  return <div className="skeleton h-[250px] w-full" aria-hidden />;
}
