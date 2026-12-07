import { config } from "../../config";
// The TxLINE guardrail: a market may only be settled once every relevant fixture is PROVEN finished.
// Proven = (1) scores feed has game_finalised/statusId 100, (2) its goals equal FPL's team scores,
// (3) the fixture record validates on-chain via read-only simulation (validate_fixture).
// Limits (honest): (3) proves the fixture record, not the score. The score proof (validateStatV4) needs a booked
// fixture (paid in TxL), which this free-tier path does not do.
import fs from "node:fs";
import path from "node:path";
import type { Connection, PublicKey } from "@solana/web3.js";
import type { Fixture } from "@matchday/fpl/types";
import type { TxlineClient } from "./auth";
import { findFinalised, homeAwayGoals, type ScoreRecord } from "./finalised";
import { simulateFixtureProof, type FixtureProofResult } from "./fixture-proof";
import type { FixtureMapping } from "./mapping";

export interface FixtureCheck {
  fplFixtureId: number;
  txFixtureId: number | null;
  finalised: boolean;
  seq?: number;
  finalisedTs?: number;
  txGoals?: { home: number; away: number };
  fplGoals?: { home: number | null; away: number | null };
  goalsMatch?: boolean;
  fixtureProof?: FixtureProofResult | null;
  /** explicit operator override (--skip-txline): logged, never silent */
  skipped?: boolean;
  problem?: string;
  ok: boolean;
}

export interface Guardrail {
  proven: boolean;
  why: string;
  fixtures: FixtureCheck[];
}

export interface GuardrailDeps {
  client: TxlineClient;
  conn: Connection;
  payer: PublicKey;
  mappings: FixtureMapping[];
  fplFixtures: Pick<Fixture, "id" | "team_h_score" | "team_a_score">[];
  /** FPL or TxLINE fixture ids the operator explicitly waived */
  skip: Set<number>;
  now?: number;
}

const memo = new Map<number, Promise<FixtureCheck>>();

// A finalised + validated result never changes, and /fixtures/validation takes ~80 s: cache successes on disk.
const CACHE_FILE = config.TXLINE_PROOF_CACHE ?? path.join(process.cwd(), "data", "txline", "proofs.json");
const readCache = (): Record<string, FixtureCheck> => {
  try {
    return JSON.parse(fs.readFileSync(CACHE_FILE, "utf8"));
  } catch {
    return {};
  }
};
const writeCache = (c: FixtureCheck) => {
  if (!c.ok || c.skipped || !c.txFixtureId) return; // only real, fully proven results
  const all = readCache();
  all[String(c.txFixtureId)] = c;
  fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
  fs.writeFileSync(CACHE_FILE, JSON.stringify(all, null, 2) + "\n");
};

async function checkOne(d: GuardrailDeps, fplId: number): Promise<FixtureCheck> {
  const m = d.mappings.find((x) => x.fplFixtureId === fplId);
  if (!m) return { fplFixtureId: fplId, txFixtureId: null, finalised: false, ok: false, problem: "no TxLINE mapping" };
  if (d.skip.has(fplId) || d.skip.has(m.txFixtureId)) return { fplFixtureId: fplId, txFixtureId: m.txFixtureId, finalised: false, skipped: true, ok: true, problem: "waived by --skip-txline" };
  const cached = readCache()[String(m.txFixtureId)];
  if (cached?.ok && cached.fplFixtureId === fplId) return cached;
  try {
    const start = Date.parse(m.kickoff);
    const old = (d.now ?? Date.now()) - start > 7 * 3600_000; // historical covers fixtures that started 6 h .. 2 weeks ago
    const records = await d.client.get<ScoreRecord[]>(old ? `/scores/historical/${m.txFixtureId}` : `/scores/snapshot/${m.txFixtureId}`);
    const fin = findFinalised(records);
    if (!fin) return { fplFixtureId: fplId, txFixtureId: m.txFixtureId, finalised: false, ok: false, problem: "no game_finalised record yet" };
    const tx = homeAwayGoals(fin, m.homeParticipant);
    const f = d.fplFixtures.find((x) => x.id === fplId);
    const fplGoals = { home: f?.team_h_score ?? null, away: f?.team_a_score ?? null };
    const goalsMatch = fplGoals.home === tx.home && fplGoals.away === tx.away;
    let fixtureProof: FixtureProofResult | null = null;
    try {
      fixtureProof = await simulateFixtureProof(d.client, d.conn, d.payer, m.txFixtureId, fin.ts);
    } catch (e) {
      fixtureProof = { validated: false, unitsConsumed: null, rootsPda: "", snapshotTs: 0, note: e instanceof Error ? e.message : String(e) };
    }
    const base = { fplFixtureId: fplId, txFixtureId: m.txFixtureId, finalised: true, seq: fin.seq, finalisedTs: fin.ts, txGoals: tx, fplGoals, goalsMatch, fixtureProof };
    if (!goalsMatch) return { ...base, ok: false, problem: `goals mismatch: TxLINE ${tx.home}-${tx.away} vs FPL ${fplGoals.home}-${fplGoals.away}` };
    if (!fixtureProof.validated) return { ...base, ok: false, problem: `on-chain fixture proof failed: ${fixtureProof.note ?? "validate_fixture returned false"}` };
    const ok = { ...base, ok: true };
    writeCache(ok);
    return ok;
  } catch (e) {
    return { fplFixtureId: fplId, txFixtureId: m.txFixtureId, finalised: false, ok: false, problem: `txline error: ${e instanceof Error ? e.message : String(e)}` };
  }
}

export async function checkGuardrail(d: GuardrailDeps, fplFixtureIds: number[]): Promise<Guardrail> {
  const fixtures = await Promise.all(
    fplFixtureIds.map((id) => {
      const key = id;
      if (!memo.has(key) || d.skip.size > 0) memo.set(key, checkOne(d, id));
      return memo.get(key)!;
    }),
  );
  const bad = fixtures.filter((f) => !f.ok);
  const done = fixtures.filter((f) => f.ok && !f.skipped).length;
  return {
    proven: bad.length === 0 && fixtures.length > 0,
    why: bad.length === 0 ? `${done}/${fixtures.length} proven${fixtures.some((f) => f.skipped) ? " (some waived)" : ""}` : `${fixtures.length - bad.length}/${fixtures.length} proven; ${bad[0].fplFixtureId}: ${bad[0].problem}`,
    fixtures,
  };
}
