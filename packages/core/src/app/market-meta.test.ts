import { describe, expect, it } from "vitest";
import { gwOfSpec, marketLabels, parseLine, parseSubjects } from "./market-meta";

describe("market-meta", () => {
  it("parses subjects from spec ids", () => {
    expect(parseSubjects("gw14:clash:68-411")).toEqual({ players: [68, 411], entries: [] });
    expect(parseSubjects("gw14:player_over:411").players).toEqual([411]);
    expect(parseSubjects("gw14:matchup:L99:11-12").entries).toEqual([11, 12]);
    expect(parseSubjects("gw14:manager_over:L99:11").entries).toEqual([11]);
    expect(parseSubjects("gw14:gw_avg:53.5")).toEqual({ players: [], entries: [] });
    expect(gwOfSpec("gw14:clash:1-2")).toBe(14);
  });
  it("parses lines", () => {
    expect(parseLine("GW14: Haaland over 5.5 pts?")).toBe(5.5);
    expect(parseLine("GW14: average over 53.5?")).toBe(53.5);
    expect(parseLine("GW14: A outscores B?")).toBeNull();
  });
  it("labels a clash in plain English", () => {
    const l = marketLabels("captain_clash", "GW14: Tavernier outscores Haaland?", 14);
    expect(l.yes).toBe("Tavernier");
    expect(l.no).toBe("Haaland");
    expect(l.rules).toContain("Tavernier wins if they score more FPL points than Haaland in GW14. A tie goes to Haaland.");
  });
  it("labels over/under markets", () => {
    const l = marketLabels("gw_average_over", "GW14: average over 53.5?", 14);
    expect([l.yes, l.no]).toEqual(["Over 53.5", "Under 53.5"]);
    expect(l.title).toBe("GW average over 53.5?");
    expect(marketLabels("gw_highest_over", "GW14: top score over 128.5?", 14).title).toBe("Top GW score over 128.5?");
    expect(marketLabels("player_over", "GW14: Haaland over 5.5 pts?", 14).rules).toContain("Haaland scores more than 5.5");
  });
});
