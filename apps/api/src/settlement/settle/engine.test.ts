import { describe, expect, it } from "vitest";
import { decide, sameOutcome, type DecideInput } from "./engine";

const ok = { ready: true, why: "" };
const proven = { proven: true, why: "" };
const base = (over: Partial<DecideInput["entry"]> = {}, rest: Partial<DecideInput> = {}): DecideInput => ({
  entry: { endTs: 1000, ...over },
  nowSecs: 2000,
  windowSecs: 7200,
  dataReady: ok,
  txlineProven: proven,
  ...rest,
});

describe("decide", () => {
  it("market still open before endTs (on-chain endTs wins)", () => {
    expect(decide(base({}, { nowSecs: 500 }))).toEqual({ phase: "market_open", etaTs: 1000 });
    expect(decide(base({ endTsOnChain: 3000 }))).toEqual({ phase: "market_open", etaTs: 3000 });
  });
  it("waits for data, then for TxLINE, then proposes", () => {
    expect(decide(base({}, { dataReady: { ready: false, why: "bonus pending" } }))).toEqual({ phase: "wait_data", why: "bonus pending" });
    expect(decide(base({}, { txlineProven: { proven: false, why: "0/2 finalised" } }))).toEqual({ phase: "wait_txline", why: "0/2 finalised" });
    expect(decide(base())).toEqual({ phase: "propose" });
  });
  const proposal = { side: "yes" as const, at: new Date(1500 * 1000).toISOString(), finalAt: new Date((1500 + 7200) * 1000).toISOString(), snapshotSha256: "x", snapshotFile: "f", evidence: {}, txline: {}, revision: 0 };
  it("dispute window then finalize", () => {
    expect(decide(base({ proposal }, { nowSecs: 2000 }))).toEqual({ phase: "window_open", etaTs: 1500 + 7200 });
    expect(decide(base({ proposal }, { nowSecs: 1500 + 7200 }))).toEqual({ phase: "finalize" });
    expect(decide(base({ proposal }, { nowSecs: 1500 + 60 }, ))).toMatchObject({ phase: "window_open" });
  });
  it("custom window (60 s)", () => {
    expect(decide(base({ proposal }, { nowSecs: 1561, windowSecs: 60 }))).toEqual({ phase: "finalize" });
  });
  it("never finalizes without data/TxLINE even after the window", () => {
    expect(decide(base({ proposal }, { nowSecs: 99999, txlineProven: { proven: false, why: "x" } }))).toMatchObject({ phase: "wait_txline" });
  });
  it("is idempotent: resolved and disputed entries are never touched", () => {
    expect(decide(base({ resolved: { side: "yes", txSig: "s", at: "t" }, proposal }, { nowSecs: 99999 }))).toEqual({ phase: "resolved" });
    expect(decide(base({ disputed: { at: "t", reason: "r" }, proposal }, { nowSecs: 99999 }))).toEqual({ phase: "disputed" });
  });
  it("a second pass right after a proposal does nothing new (window_open)", () => {
    expect(decide(base({ proposal }, { nowSecs: 1501 })).phase).toBe("window_open");
  });
});

describe("sameOutcome", () => {
  it("compares side and evidence regardless of key order", () => {
    expect(sameOutcome({ side: "yes", evidence: { a: 1, b: 2 } }, { side: "yes", evidence: { b: 2, a: 1 } })).toBe(true);
    expect(sameOutcome({ side: "yes", evidence: { a: 1 } }, { side: "yes", evidence: { a: 2 } })).toBe(false);
    expect(sameOutcome({ side: "yes", evidence: { a: 1 } }, { side: "no", evidence: { a: 1 } })).toBe(false);
  });
});
