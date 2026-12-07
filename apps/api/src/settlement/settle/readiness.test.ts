import {describe, expect, it} from "vitest";
import {dataReady, kindClass} from "./readiness";

describe("dataReady", () => {
  const rows = [{ date: "2026-12-05", event: 14, bonus_added: true }, { date: "2026-12-06", event: 14, bonus_added: false }];
  it("global/entry markets need data_checked", () => {
    expect(dataReady({ kind: "global", eventDataChecked: false, statusRows: rows, gw: 14, fixtureDates: ["2026-12-05"] }).ready).toBe(false);
    expect(dataReady({ kind: "entry", eventDataChecked: true, statusRows: [], gw: 14, fixtureDates: [] }).ready).toBe(true);
  });
  it("player markets need bonus_added on every relevant date", () => {
    expect(dataReady({ kind: "player", eventDataChecked: false, statusRows: rows, gw: 14, fixtureDates: ["2026-12-05"] }).ready).toBe(true);
    expect(dataReady({ kind: "player", eventDataChecked: false, statusRows: rows, gw: 14, fixtureDates: ["2026-12-05", "2026-12-06"] })).toMatchObject({ ready: false });
    expect(dataReady({ kind: "player", eventDataChecked: false, statusRows: [], gw: 14, fixtureDates: ["2026-12-05"] }).ready).toBe(false);
  });
  it("classifies kinds", () => {
    expect(kindClass("captain_clash")).toBe("player");
    expect(kindClass("gw_highest_over")).toBe("global");
    expect(kindClass("manager_over")).toBe("entry");
  });
});
