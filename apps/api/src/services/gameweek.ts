import { listWeeks as sqlListWeeks } from "../db/queries/markets";
import { db } from "../db/pool";

import { deriveGwState } from "@matchday/core/app/gw-state";
import { currentAndNextEvent, getBootstrap, getFixtures, gwWindow } from "@matchday/fpl/index";

const cache = new Map<string, { at: number; body: unknown }>();
const TTL_MS = 15_000;

/** GET /api/gw/auto/state or /api/gw/14/state. "auto" = next GW if it has markets, else the current one. */
export async function gameweekState(raw: string) {
  const hit = cache.get(raw);
  if (hit && Date.now() - hit.at < TTL_MS) return { ...(hit.body as object), now: new Date().toISOString() };
    const [bootstrap, result] = await Promise.all([getBootstrap(), db.query<{gw:number}>(sqlListWeeks)]);
    const weeks = result.rows.map(row => row.gw);
    const { current, next } = currentAndNextEvent(bootstrap);
    let id: number | undefined;
    if (raw === "auto") {
      id = next && weeks.includes(next.id) ? next.id : (current?.id ?? next?.id);
    } else id = Number(raw);
    const event = bootstrap.events.find((e) => e.id === id);
    if (!event) return null;
    const win = gwWindow(await getFixtures(event.id));
    const now = new Date();
    const body = {
      gw: event.id,
      state: deriveGwState({
        deadline: event.deadline_time,
        firstKickoff: win?.firstKickoff.toISOString() ?? null,
        estimatedEnd: win?.estimatedEnd.toISOString() ?? null,
        dataChecked: event.data_checked,
        finished: event.finished,
        now,
      }),
      deadline: event.deadline_time,
      firstKickoff: win?.firstKickoff.toISOString() ?? null,
      estimatedEnd: win?.estimatedEnd.toISOString() ?? null,
      hasMarkets: weeks.includes(event.id),
      now: now.toISOString(),
    };
    cache.set(raw, { at: Date.now(), body });
    return body;
}
