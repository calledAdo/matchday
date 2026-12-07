// Core FPL client. Deliberately free of Next-only imports so scripts can use it.
// App code should import from `lib/fpl/server.ts` (adds the `server-only` guard).
import { cacheGet, cacheSet } from "./cache";
import type {
  Bootstrap,
  ElementSummary,
  Entry,
  EntryHistory,
  EntryPicks,
  EventLive,
  EventStatus,
  Fixture,
} from "./types";

export const FPL_BASE_URL = "https://fantasy.premierleague.com/api";

const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const SECOND = 1000;
const MINUTE = 60 * SECOND;

export interface TtlConfig {
  bootstrap: number;
  fixtures: number;
  live: number;
  eventStatus: number;
  entry: number;
  picks: number;
  history: number;
  elementSummary: number;
}

const ttl: TtlConfig = {
  bootstrap: 5 * MINUTE,
  fixtures: 5 * MINUTE,
  live: 30 * SECOND,
  eventStatus: 60 * SECOND,
  entry: 2 * MINUTE,
  picks: 10 * MINUTE,
  history: 10 * MINUTE,
  elementSummary: 5 * MINUTE,
};

/** Override per-endpoint cache TTLs (milliseconds). */
export function configureTtl(overrides: Partial<TtlConfig>): void {
  Object.assign(ttl, overrides);
}

const retry = { retries: 3, baseDelayMs: 500 };

/** Configure retry behaviour for 429/5xx (tests set baseDelayMs to 0). */
export function configureRetry(overrides: Partial<typeof retry>): void {
  Object.assign(retry, overrides);
}

export class FplHttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly url: string,
  ) {
    super(`FPL request failed: ${status} ${url}`);
    this.name = "FplHttpError";
  }
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** GET json. Returns null on 404 when `nullOn404`. Retries 429/5xx and network errors with backoff. */
async function request<T>(path: string, ttlMs: number, nullOn404: boolean): Promise<T | null> {
  const url = `${FPL_BASE_URL}${path}`;
  const cached = cacheGet<T>(url);
  if (cached !== undefined) return cached;

  let lastError: unknown;
  for (let attempt = 0; attempt <= retry.retries; attempt++) {
    if (attempt > 0) await sleep(retry.baseDelayMs * 2 ** (attempt - 1));
    let res: Response;
    try {
      res = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } });
    } catch (err) {
      lastError = err;
      continue;
    }
    if (res.status === 404 && nullOn404) return null;
    if (res.status === 429 || res.status >= 500) {
      lastError = new FplHttpError(res.status, url);
      continue;
    }
    if (!res.ok) throw new FplHttpError(res.status, url);
    const data = (await res.json()) as T;
    cacheSet(url, data, ttlMs);
    return data;
  }
  throw lastError instanceof Error ? lastError : new Error(`FPL request failed: ${url}`);
}

async function get<T>(path: string, ttlMs: number): Promise<T> {
  const data = await request<T>(path, ttlMs, false);
  return data as T; // non-null: nullOn404=false never returns null
}

export const getBootstrap = () => get<Bootstrap>("/bootstrap-static/", ttl.bootstrap);
export const getFixtures = (gw: number) => get<Fixture[]>(`/fixtures/?event=${gw}`, ttl.fixtures);
export const getEventLive = (gw: number) => get<EventLive>(`/event/${gw}/live/`, ttl.live);
export const getEventStatus = () => get<EventStatus>("/event-status/", ttl.eventStatus);
export const getEntry = (entryId: number) => get<Entry>(`/entry/${entryId}/`, ttl.entry);
export const getEntryHistory = (entryId: number) => get<EntryHistory>(`/entry/${entryId}/history/`, ttl.history);
export const getElementSummary = (elementId: number) =>
  get<ElementSummary>(`/element-summary/${elementId}/`, ttl.elementSummary);

/** Picks are hidden before the GW deadline: FPL answers 404, which is expected -> null. */
export const getEntryPicks = (entryId: number, gw: number) =>
  request<EntryPicks>(`/entry/${entryId}/event/${gw}/picks/`, ttl.picks, true);

