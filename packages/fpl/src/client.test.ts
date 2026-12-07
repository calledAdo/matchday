import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearFplCache } from "./cache";
import { configureRetry, FplHttpError, getBootstrap, getEntryPicks } from "./client";
import { currentAndNextEvent, gwWindow, isPostDeadline } from "./helpers";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
  clearFplCache();
  configureRetry({ retries: 2, baseDelayMs: 0 });
});
afterEach(() => vi.unstubAllGlobals());

describe("FPL client", () => {
  it("getEntryPicks returns null on 404 (picks hidden before the deadline)", async () => {
    const f = vi.fn().mockResolvedValue(json({ detail: "Not found." }, 404));
    vi.stubGlobal("fetch", f);
    await expect(getEntryPicks(123, 14)).resolves.toBeNull();
    expect(f).toHaveBeenCalledTimes(1);
    expect(f.mock.calls[0][0]).toBe("https://fantasy.premierleague.com/api/entry/123/event/14/picks/");
  });
  it("returns picks on 200", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ active_chip: null, picks: [{ element: 1, multiplier: 2, is_captain: true }] })));
    const r = await getEntryPicks(1, 13);
    expect(r?.picks[0].multiplier).toBe(2);
  });
  it("sends a browser-like User-Agent", async () => {
    const f = vi.fn().mockResolvedValue(json({ events: [] }));
    vi.stubGlobal("fetch", f);
    await getBootstrap();
    expect(f.mock.calls[0][1].headers["User-Agent"]).toMatch(/Mozilla\/5\.0/);
  });
  it("caches responses", async () => {
    const f = vi.fn().mockResolvedValue(json({ events: [] }));
    vi.stubGlobal("fetch", f);
    await getBootstrap();
    await getBootstrap();
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("retries 429/5xx then succeeds", async () => {
    const f = vi.fn().mockResolvedValueOnce(json({}, 429)).mockResolvedValueOnce(json({}, 503)).mockResolvedValueOnce(json({ events: [] }));
    vi.stubGlobal("fetch", f);
    await expect(getBootstrap()).resolves.toEqual({ events: [] });
    expect(f).toHaveBeenCalledTimes(3);
  });
  it("throws after exhausting retries and on other 4xx", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({}, 500)));
    await expect(getBootstrap()).rejects.toBeInstanceOf(FplHttpError);
    clearFplCache();
    const f = vi.fn().mockResolvedValue(json({}, 403));
    vi.stubGlobal("fetch", f);
    await expect(getBootstrap()).rejects.toMatchObject({ status: 403 });
    expect(f).toHaveBeenCalledTimes(1);
  });
});

describe("helpers", () => {
  it("currentAndNextEvent", () => {
    const events = [
      { id: 13, is_current: true, is_next: false },
      { id: 14, is_current: false, is_next: true },
    ] as never;
    const r = currentAndNextEvent({ events });
    expect([r.current?.id, r.next?.id]).toEqual([13, 14]);
  });
  it("isPostDeadline", () => {
    const ev = { deadline_time: "2026-12-05T11:00:00Z" };
    expect(isPostDeadline(ev, new Date("2026-12-05T10:59:59Z"))).toBe(false);
    expect(isPostDeadline(ev, new Date("2026-12-05T11:00:00Z"))).toBe(true);
  });
  it("gwWindow adds 115 min and ignores missing kickoffs", () => {
    const w = gwWindow([{ kickoff_time: "2026-12-05T12:30:00Z" }, { kickoff_time: null }, { kickoff_time: "2026-12-06T16:30:00Z" }]);
    expect(w?.firstKickoff.toISOString()).toBe("2026-12-05T12:30:00.000Z");
    expect(w?.estimatedEnd.toISOString()).toBe("2026-12-06T18:25:00.000Z");
    expect(gwWindow([])).toBeNull();
  });
});
