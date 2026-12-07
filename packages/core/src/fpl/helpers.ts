import type { Bootstrap, FplEvent, Fixture } from "./types";

export const FIXTURE_DURATION_MS = 115 * 60 * 1000;

export function currentAndNextEvent(bootstrap: Pick<Bootstrap, "events">): {
  current: FplEvent | null;
  next: FplEvent | null;
} {
  const current = bootstrap.events.find((e) => e.is_current) ?? null;
  const next = bootstrap.events.find((e) => e.is_next) ?? null;
  return { current, next };
}

export function isPostDeadline(event: Pick<FplEvent, "deadline_time">, now: Date = new Date()): boolean {
  return now.getTime() >= Date.parse(event.deadline_time);
}

export interface GwWindow {
  firstKickoff: Date;
  lastKickoff: Date;
  /** lastKickoff + 115 minutes */
  estimatedEnd: Date;
}

/** Kickoff span of a GW. Fixtures without a kickoff time (postponed/TBC) are ignored. */
export function gwWindow(fixtures: Pick<Fixture, "kickoff_time">[]): GwWindow | null {
  const times = fixtures
    .map((f) => (f.kickoff_time ? Date.parse(f.kickoff_time) : NaN))
    .filter((t) => !Number.isNaN(t));
  if (times.length === 0) return null;
  const first = Math.min(...times);
  const last = Math.max(...times);
  return {
    firstKickoff: new Date(first),
    lastKickoff: new Date(last),
    estimatedEnd: new Date(last + FIXTURE_DURATION_MS),
  };
}
