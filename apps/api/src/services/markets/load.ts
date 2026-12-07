// Fetches live FPL data and runs the T1 generators. Used by scripts (Node).
import {
  currentAndNextEvent,
  getBootstrap,
  getElementSummary,
  getFixtures,
} from "@matchday/fpl/index";
import type { ElementHistoryRow } from "@matchday/fpl/index";
import { generateGlobalMarkets, globalCandidateIds } from "@matchday/core/markets/global";
import type { MarketSpec } from "@matchday/core/markets/types";

import { mapLimit } from "@matchday/core/map-limit";
export { mapLimit };

export async function resolveGw(gw?: number) {
  const bootstrap = await getBootstrap();
  const { current, next } = currentAndNextEvent(bootstrap);
  const id = gw ?? next?.id ?? current?.id;
  const event = bootstrap.events.find((e) => e.id === id);
  if (!id || !event) throw new Error(`gameweek not found: ${gw ?? "(auto)"}`);
  return { bootstrap, gw: id, event };
}

export async function loadGlobalSpecs(gw?: number, now = new Date()): Promise<{ gw: number; specs: MarketSpec[] }> {
  const { bootstrap, gw: id } = await resolveGw(gw);
  const fixtures = await getFixtures(id);
  const histories = new Map<number, ElementHistoryRow[]>();
  await mapLimit(globalCandidateIds(bootstrap, fixtures), 4, async (el) => {
    histories.set(el, (await getElementSummary(el)).history);
  });
  return { gw: id, specs: generateGlobalMarkets({ bootstrap, fixtures, gw: id, now, histories }) };
}

