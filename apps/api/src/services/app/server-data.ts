// Server-side assembly of the /api/markets payload. Node only.
import { fetchMarketStates } from "@matchday/chain/markets";
import { readOnlyClient } from "@matchday/chain/client";
import { getBootstrap, getEntry, getEntryPicks, getEventLive } from "@matchday/fpl/index";
import { type RegistryEntry } from "@matchday/core/markets/registry-types";
import { managerLivePoints } from "@matchday/core/app/live-points";
import { gwOfSpec, parseLine, parseSubjects } from "@matchday/core/app/market-meta";

import type { SubjectInfo, MarketItem, MarketsPayload } from '@matchday/core/app/types';
async function subjectsFor(entry: RegistryEntry, gw: number, ctx: Ctx): Promise<SubjectInfo[]> {
  const { players: parsed, entries } = parseSubjects(entry.specId);
  const players = entry.matchup ? [...new Set([...entry.matchup.a.players, ...entry.matchup.b.players])] : parsed;
  const out: SubjectInfo[] = [];
  for (const id of players) {
    const el = ctx.elements.get(id);
    const row = ctx.live.get(gw)?.get(id);
    out.push({ id, type: "player", name: el ?? `Player ${id}`, points: row ? row.total_points : null, minutes: row ? row.minutes : null });
  }
  for (const id of entries) {
    let name = `Entry ${id}`;
    let points: number | null = null;
    try {
      name = (await getEntry(id)).name;
    } catch {}
    try {
      const picks = await getEntryPicks(id, gw);
      const live = ctx.live.get(gw);
      if (picks && live) points = managerLivePoints(picks.picks, live, picks.entry_history?.event_transfers_cost ?? 0);
    } catch {}
    out.push({ id, type: "entry", name, points, minutes: null });
  }
  return out;
}

interface Ctx {
  elements: Map<number, string>;
  live: Map<number, Map<number, { total_points: number; minutes: number }>>;
}

export async function buildMarketsPayload(gw: number | "all", registry:RegistryEntry[]): Promise<MarketsPayload> {
  const gws = gw === "all" ? [...new Set(registry.map(entry=>gwOfSpec(entry.specId)).filter((week):week is number=>!!week))] : [gw];
  const entries = registry;
  if (entries.length === 0) return { gw, markets: [], fetchedAt: new Date().toISOString() };

  const bootstrap = await getBootstrap();
  const ctx: Ctx = { elements: new Map(bootstrap.elements.map((e) => [e.id, e.web_name])), live: new Map() };
  const eventById = new Map(bootstrap.events.map((e) => [e.id, e]));
  // live points only make sense once a GW has started
  for (const g of gws) {
    const ev = eventById.get(g);
    if (!ev || Date.parse(ev.deadline_time) > Date.now()) continue;
    try {
      const l = await getEventLive(g);
      ctx.live.set(g, new Map(l.elements.map((e) => [e.id, { total_points: e.stats.total_points, minutes: e.stats.minutes }])));
    } catch {}
  }

  const states = await fetchMarketStates(readOnlyClient(), entries.map((e) => e.marketPda));
  const byPda = new Map(states.map((s) => [s.pda, s]));
  const markets: MarketItem[] = [];
  for (const e of entries) {
    const g = gwOfSpec(e.specId) ?? 0;
    markets.push({ ...e, gw: g, line: parseLine(e.question), live: byPda.get(e.marketPda) ?? null, subjects: await subjectsFor(e, g, ctx) });
  }
  return { gw, markets, fetchedAt: new Date().toISOString() };
}
