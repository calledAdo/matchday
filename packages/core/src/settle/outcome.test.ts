import { describe, expect, it } from "vitest";
import { computeOutcome, dataNeeds, resolutionFromEntry, type OutcomeData } from "./outcome";

const data = (o: Partial<OutcomeData> = {}): OutcomeData => ({ playerPoints: {}, eventFields: { average_entry_score: null, highest_score: null }, entries: {}, ...o });

describe("resolutionFromEntry", () => {
  it("rebuilds every kind", () => {
    expect(resolutionFromEntry({ specId: "gw14:clash:68-411", kind: "captain_clash", question: "GW14: A outscores B?" }, 14)).toMatchObject({ type: "player_points_compare", a: 68, b: 411 });
    expect(resolutionFromEntry({ specId: "gw14:player_over:411", kind: "player_over", question: "GW14: Haaland over 5.5 pts?" }, 14)).toMatchObject({ type: "player_points_over", element: 411, line: 5.5 });
    expect(resolutionFromEntry({ specId: "gw14:gw_avg:53.5", kind: "gw_average_over", question: "GW14: average over 53.5?" }, 14)).toMatchObject({ field: "average_entry_score", line: 53.5 });
    expect(resolutionFromEntry({ specId: "gw14:gw_highest:128.5", kind: "gw_highest_over", question: "GW14: top score over 128.5?" }, 14)).toMatchObject({ field: "highest_score", line: 128.5 });
    expect(resolutionFromEntry({ specId: "gw14:matchup:L9:11-12", kind: "league_matchup", question: "x" }, 14)).toMatchObject({ type: "entry_points_compare", a: 11, b: 12 });
    expect(resolutionFromEntry({ specId: "gw14:manager_over:L9:11", kind: "manager_over", question: "GW14: X over 61.5 pts?" }, 14)).toMatchObject({ type: "entry_points_over", entry: 11, line: 61.5 });
  });
});

describe("computeOutcome", () => {
  const clash = { type: "player_points_compare", gw: 1, a: 1, b: 2, rule: "a_gt_b_strict", source: "event_live.total_points" } as const;
  it("player compare: strict, tie is NO", () => {
    expect(computeOutcome(clash, data({ playerPoints: { 1: 9, 2: 4 } })).side).toBe("yes");
    expect(computeOutcome(clash, data({ playerPoints: { 1: 4, 2: 9 } })).side).toBe("no");
    expect(computeOutcome(clash, data({ playerPoints: { 1: 6, 2: 6 } })).side).toBe("no");
  });
  it("double gameweek totals are used as given (already summed by FPL live)", () => {
    expect(computeOutcome(clash, data({ playerPoints: { 1: 13, 2: 12 } })).side).toBe("yes");
  });
  it("player over: strictly above the half-point line", () => {
    const r = { type: "player_points_over", gw: 1, element: 1, line: 5.5, rule: "points_gt_line", source: "event_live.total_points" } as const;
    expect(computeOutcome(r, data({ playerPoints: { 1: 6 } })).side).toBe("yes");
    expect(computeOutcome(r, data({ playerPoints: { 1: 5 } })).side).toBe("no");
  });
  it("event field over", () => {
    const r = { type: "event_field_over", gw: 1, field: "average_entry_score", line: 53.5, rule: "value_gt_line", source: "bootstrap.events" } as const;
    expect(computeOutcome(r, data({ eventFields: { average_entry_score: 54, highest_score: null } })).side).toBe("yes");
    expect(computeOutcome(r, data({ eventFields: { average_entry_score: 53, highest_score: null } })).side).toBe("no");
  });
  it("entry compare uses NET points (hits), tie is NO", () => {
    const r = { type: "entry_points_compare", gw: 1, a: 1, b: 2, rule: "a_net_gt_b_net", source: "entry_history.points - entry_history.event_transfers_cost" } as const;
    expect(computeOutcome(r, data({ entries: { 1: { points: 60, transferCost: 4 }, 2: { points: 55, transferCost: 0 } } })).side).toBe("yes");
    expect(computeOutcome(r, data({ entries: { 1: { points: 60, transferCost: 8 }, 2: { points: 55, transferCost: 0 } } })).side).toBe("no"); // 52 < 55
    expect(computeOutcome(r, data({ entries: { 1: { points: 59, transferCost: 4 }, 2: { points: 55, transferCost: 0 } } })).side).toBe("no"); // 55 vs 55 tie
  });
  it("entry over uses net points", () => {
    const r = { type: "entry_points_over", gw: 1, entry: 1, line: 61.5, rule: "net_points_gt_line", source: "entry_history.points - entry_history.event_transfers_cost" } as const;
    expect(computeOutcome(r, data({ entries: { 1: { points: 66, transferCost: 4 } } })).side).toBe("yes"); // 62
    expect(computeOutcome(r, data({ entries: { 1: { points: 66, transferCost: 8 } } })).side).toBe("no"); // 58
  });
  it("missing data throws (never guesses)", () => {
    expect(() => computeOutcome(clash, data({ playerPoints: { 1: 4 } }))).toThrow(/missing data/);
  });
  it("reports what data a resolution needs", () => {
    expect(dataNeeds(clash)).toEqual({ players: [1, 2], entries: [], event: false });
  });
});

