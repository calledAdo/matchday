// Settlement runner (Node). Phases: propose (after endTs, data final, TxLINE proven) -> finalize (after window) -> resolve on-chain.
// Idempotent: safe to run every 10 minutes. gw14 is only ever dry-run in development; real runs are explicit.
import fs from "node:fs";
import path from "node:path";
import { PublicKey, type Connection } from "@solana/web3.js";
import type { PmAmmClient } from "@pm-amm/sdk";
import { gwOfSpec, parseSubjects } from "@matchday/core/app/market-meta";
import { chainNow } from "@matchday/chain/clock";
import { getBootstrap, getEntryHistory, getEventLive, getEventStatus, getFixtures } from "@matchday/fpl/index";
import type { Bootstrap, Fixture, FplEvent } from "@matchday/fpl/types";
import { type Proposal, type RegistryEntry } from "@matchday/core/markets/registry-types";
import { TxlineClient, loadCreds } from "../txline/auth";
import { checkGuardrail, type Guardrail } from "../txline/guardrail";
import { mapFixtures, type FixtureMapping, type TxFixture } from "../txline/mapping";
import { decide, sameOutcome, type Phase } from "./engine";
import { computeOutcome, dataNeeds, resolutionFromEntry, type Outcome, type OutcomeData } from "@matchday/core/settle/outcome";
import { dataReady, kindClass, type Readiness } from "./readiness";
import { writeSnapshot } from "./snapshot";
import { readRegistry, patchEntry } from '../../db/queries/markets';

export interface RunOptions {
  gw: number;
  dryRun: boolean;
  windowSecs: number;
  only?: string;
  /** FPL or TxLINE fixture ids the operator explicitly waives (logged in the proposal) */
  skipTxline: Set<number>;
  /** --void <specId>: mark disputed, then stop */
  voidSpec?: string;
  conn: Connection;
  keeper: PublicKey;
  client?: PmAmmClient;
  log?: (s: string) => void;
}

export interface Row {
  specId: string;
  question: string;
  dataReady: string;
  txline: string;
  outcome: string;
  phase: string;
  eta: string;
  action: string;
}

interface Ctx {
  bootstrap: Bootstrap;
  event: FplEvent;
  fixtures: Fixture[];
  statusRows: { date: string; event: number; bonus_added: boolean }[];
  mappings: FixtureMapping[];
  unmapped: { fplFixtureId: number; reason: string }[];
  txline: TxlineClient;
}

async function loadCtx(o: RunOptions): Promise<Ctx> {
  const bootstrap = await getBootstrap();
  const event = bootstrap.events.find((e) => e.id === o.gw);
  if (!event) throw new Error(`GW${o.gw} not found`);
  const fixtures = await getFixtures(o.gw);
  const status = await getEventStatus();
  const creds = loadCreds();
  if (!creds) throw new Error("TxLINE not activated. Run: pnpm tsx scripts/txline-activate.ts");
  const txline = new TxlineClient(creds.apiToken);
  const times = fixtures.map((f) => (f.kickoff_time ? Date.parse(f.kickoff_time) : NaN)).filter((t) => !Number.isNaN(t));
  const afterTs = Math.max(Date.now() - 13.5 * 86400_000, Math.min(...times) - 6 * 3600_000);
  const sched = await txline.get<(TxFixture & { CompetitionId: number })[]>("/fixtures-schedule", { afterTs: Math.floor(afterTs), beforeTs: Math.floor(Math.max(...times) + 6 * 3600_000), competitionId: 8 });
  const teamName = (id: number) => bootstrap.teams.find((t) => t.id === id)?.name ?? `team ${id}`;
  const { mapped, unmapped } = mapFixtures(fixtures, teamName, sched);
  fs.mkdirSync(path.join(process.cwd(), "data", "txline"), { recursive: true });
  fs.writeFileSync(path.join(process.cwd(), "data", "txline", `gw${o.gw}-fixtures.json`), JSON.stringify({ gw: o.gw, mapped, unmapped }, null, 2) + "\n");
  return { bootstrap, event, fixtures, statusRows: status.status.map((s) => ({ date: s.date, event: s.event, bonus_added: s.bonus_added })), mappings: mapped, unmapped, txline };
}

function relevantFixtures(e: RegistryEntry, c: Ctx): Fixture[] {
  if (kindClass(e.kind) !== "player") return c.fixtures; // GW-wide and manager markets depend on the whole GW
  const players = e.kind === "curator_matchup" ? dataNeeds(resolutionFromEntry(e, gwOfSpec(e.specId) ?? 0)).players : parseSubjects(e.specId).players;
  const teams = new Set(players.map((id) => c.bootstrap.elements.find((x) => x.id === id)?.team));
  return c.fixtures.filter((f) => teams.has(f.team_h) || teams.has(f.team_a));
}

async function fetchOutcome(e: RegistryEntry, gw: number, c: Ctx): Promise<{ outcome: Outcome; snapshot: unknown }> {
  const res = resolutionFromEntry(e, gw);
  const need = dataNeeds(res);
  const data: OutcomeData = { playerPoints: {}, eventFields: { average_entry_score: null, highest_score: null }, entries: {} };
  const snap: Record<string, unknown> = { gw, specId: e.specId, resolution: res, sources: [] as string[] };
  const sources = snap.sources as string[];
  if (need.players.length) {
    const live = await getEventLive(gw);
    sources.push(`https://fantasy.premierleague.com/api/event/${gw}/live/`);
    const rows = need.players.map((id) => live.elements.find((x) => x.id === id));
    snap.eventLive = rows;
    need.players.forEach((id, i) => {
      if (rows[i]) data.playerPoints[id] = rows[i]!.stats.total_points;
    });
  }
  if (need.event) {
    sources.push("https://fantasy.premierleague.com/api/bootstrap-static/ (events[])");
    snap.event = c.event;
    // FPL reports 0 / null until the GW has been played: treat those as "not available" rather than a real value
    data.eventFields = { average_entry_score: c.event.average_entry_score > 0 ? c.event.average_entry_score : null, highest_score: c.event.highest_score && c.event.highest_score > 0 ? c.event.highest_score : null };
  }
  if (need.entries.length) {
    const rows: Record<number, unknown> = {};
    for (const id of need.entries) {
      const h = await getEntryHistory(id);
      sources.push(`https://fantasy.premierleague.com/api/entry/${id}/history/`);
      const row = h.current.find((r) => r.event === gw) as ({ points: number; event_transfers_cost: number } & Record<string, unknown>) | undefined;
      rows[id] = row ?? null;
      if (row) data.entries[id] = { points: row.points, transferCost: row.event_transfers_cost };
    }
    snap.entryHistory = rows;
  }
  return { outcome: computeOutcome(res, data), snapshot: snap };
}

const iso = (s: number) => new Date(s * 1000).toISOString().replace(".000Z", "Z");
const dur = (secs: number) => (secs <= 0 ? "now" : secs >= 3600 ? `${Math.floor(secs / 3600)}h ${Math.floor((secs % 3600) / 60)}m` : `${Math.floor(secs / 60)}m ${secs % 60}s`);

export async function runSettlement(o: RunOptions): Promise<Row[]> {
  const patch = (id: string, value: Partial<RegistryEntry>) => patchEntry(o.gw,id,value);
  const log = o.log ?? console.log;
  if (o.voidSpec) {
    await patch(o.voidSpec, { disputed: { at: new Date().toISOString(), reason: "voided by operator (manual review)" } });
    log(`marked ${o.voidSpec} as disputed. It will never be auto-resolved.`);
    return [];
  }
  const c = await loadCtx(o);
  const registry = await readRegistry(o.gw);
  const entries = registry.filter((e) => (gwOfSpec(e.specId) ?? o.gw) === o.gw && (!o.only || e.specId === o.only));
  const nowSecs = await chainNow(o.conn);
  const rows: Row[] = [];
  const deps = { client: c.txline, conn: o.conn, payer: o.keeper, mappings: c.mappings, fplFixtures: c.fixtures, skip: o.skipTxline };

  for (let e of entries) {
    const rel = relevantFixtures(e, c);
    const dates = rel.filter((f) => f.kickoff_time).map((f) => f.kickoff_time!.slice(0, 10));
    const ready: Readiness = dataReady({ kind: kindClass(e.kind), eventDataChecked: c.event.data_checked, statusRows: c.statusRows, gw: o.gw, fixtureDates: dates });
    const guard: Guardrail = await checkGuardrail(deps, rel.map((f) => f.id));
    let phase: Phase = decide({ entry: e, nowSecs, windowSecs: o.windowSecs, dataReady: ready, txlineProven: { proven: guard.proven, why: guard.why } });
    let outcomeStr = "n/a";
    let fresh: { outcome: Outcome; snapshot: unknown } | null = null;
    try {
      fresh = await fetchOutcome(e, o.gw, c);
      outcomeStr = `${fresh.outcome.side.toUpperCase()}${phase.phase === "propose" || phase.phase === "finalize" || phase.phase === "window_open" || phase.phase === "resolved" ? "" : " (provisional)"}`;
    } catch (err) {
      outcomeStr = `n/a (${err instanceof Error ? err.message : err})`;
    }
    let action = "none";

    if (!o.dryRun && fresh && (phase.phase === "propose" || phase.phase === "finalize")) {
      const mk = (revision: number): Proposal => {
        const snap = writeSnapshot(o.gw, e.specId, fresh!.snapshot);
        const nowMs = Date.now();
        return { side: fresh!.outcome.side, at: new Date(nowMs).toISOString(), finalAt: new Date(nowMs + o.windowSecs * 1000).toISOString(), snapshotSha256: snap.sha256, snapshotFile: snap.file, evidence: fresh!.outcome.evidence, txline: { ...guard, skipped: [...o.skipTxline] }, revision };
      };
      if (phase.phase === "propose") {
        e = await patch(e.specId, { proposal: mk(0) });
        action = `PROPOSED ${fresh.outcome.side.toUpperCase()}`;
        phase = { phase: "window_open", etaTs: Math.floor(Date.parse(e.proposal!.at) / 1000) + o.windowSecs };
      } else if (e.proposal && !sameOutcome(e.proposal, fresh.outcome)) {
        e = await patch(e.specId, { proposal: mk(e.proposal.revision + 1) });
        action = `FPL DATA CHANGED: re-proposed ${fresh.outcome.side.toUpperCase()} (window restarts)`;
        phase = { phase: "window_open", etaTs: Math.floor(Date.parse(e.proposal!.at) / 1000) + o.windowSecs };
      } else if (e.proposal) {
        if (!o.client) throw new Error("no chain client for finalize");
        const market = new PublicKey(e.marketPda);
        let sig = "";
        for (let attempt = 1; attempt <= 12; attempt++) {
          try {
            sig = await o.client.send.resolveMarket(market, e.proposal.side);
            break;
          } catch (err) {
            if (attempt === 12) throw err;
            log(`  resolve attempt ${attempt} failed (${(err instanceof Error ? err.message : String(err)).split("\n")[0]}); retrying in 5s (cluster clock may lag)`);
            await new Promise((r) => setTimeout(r, 5000));
          }
        }
        e = await patch(e.specId, { resolved: { side: e.proposal.side, txSig: sig, at: new Date().toISOString() } });
        action = `RESOLVED ${e.proposal!.side.toUpperCase()} tx ${sig}`;
        phase = { phase: "resolved" };
      }
    }

    const phaseStr = (() => {
      switch (phase.phase) {
        case "market_open": return "market open";
        case "wait_data": return "waiting: data";
        case "wait_txline": return "waiting: txline";
        case "window_open": return "window open";
        default: return phase.phase;
      }
    })();
    const eta = "etaTs" in phase ? `${iso(phase.etaTs)} (${dur(phase.etaTs - nowSecs)})` : "";
    rows.push({ specId: e.specId, question: e.question, dataReady: `${ready.ready ? "yes" : "no"}: ${ready.why}`, txline: `${guard.proven ? "yes" : "no"}: ${guard.why}`, outcome: outcomeStr, phase: phaseStr, eta, action });
  }
  if (c.unmapped.length) log(`TxLINE: ${c.unmapped.length} FPL fixture(s) unmapped: ${c.unmapped.map((u) => u.reason).join("; ")}`);
  return rows;
}
