import { describe, expect, it } from "vitest";
import { findFinalised, homeAwayGoals } from "./finalised";
import { mapFixtures, normalizeTeam, type TxFixture } from "./mapping";

const names: Record<number, string> = { 1: "Man City", 2: "Spurs", 3: "Nott'm Forest", 4: "Man Utd", 5: "Hull City" };
const tx = (id: number, ko: string, p1: string, p2: string): TxFixture => ({ FixtureId: id, StartTime: Date.parse(ko), Participant1: p1, Participant2: p2, Participant1IsHome: true });

describe("normalizeTeam", () => {
  it("aliases FPL and TxLINE spellings", () => {
    expect(normalizeTeam("Man City")).toBe(normalizeTeam("Manchester City"));
    expect(normalizeTeam("Nott'm Forest")).toBe(normalizeTeam("Nottingham Forest"));
    expect(normalizeTeam("Spurs")).toBe(normalizeTeam("Tottenham"));
    expect(normalizeTeam("Man Utd")).toBe(normalizeTeam("Manchester Utd"));
    expect(normalizeTeam("Hull City")).toBe(normalizeTeam("Hull"));
    expect(normalizeTeam("Man City")).not.toBe(normalizeTeam("Man Utd"));
  });
});

describe("mapFixtures", () => {
  const fpl = [
    { id: 10, kickoff_time: "2026-12-05T15:00:00Z", team_h: 1, team_a: 2 },
    { id: 11, kickoff_time: "2026-12-05T15:00:00Z", team_h: 3, team_a: 4 },
  ];
  it("maps by kickoff (+-10 min) and names, records home participant", () => {
    const r = mapFixtures(fpl, (i) => names[i], [tx(100, "2026-12-05T15:05:00Z", "Manchester City", "Tottenham"), tx(101, "2026-12-05T15:00:00Z", "Manchester Utd", "Nottingham Forest")]);
    expect(r.unmapped).toEqual([]);
    expect(r.mapped.find((m) => m.fplFixtureId === 10)).toMatchObject({ txFixtureId: 100, homeParticipant: 1 });
    expect(r.mapped.find((m) => m.fplFixtureId === 11)).toMatchObject({ txFixtureId: 101, homeParticipant: 2 }); // feed lists Utd first
  });
  it("reports unmapped when kickoff is >10 min off or names differ", () => {
    const r = mapFixtures(fpl, (i) => names[i], [tx(100, "2026-12-05T15:30:00Z", "Manchester City", "Tottenham"), tx(101, "2026-12-05T15:00:00Z", "Hull", "Nottingham Forest")]);
    expect(r.mapped).toHaveLength(0);
    expect(r.unmapped).toHaveLength(2);
  });
  it("does not reuse a TxLINE fixture twice", () => {
    const r = mapFixtures([fpl[0], { ...fpl[0], id: 12 }], (i) => names[i], [tx(100, "2026-12-05T15:00:00Z", "Manchester City", "Tottenham")]);
    expect(r.mapped).toHaveLength(1);
    expect(r.unmapped).toHaveLength(1);
  });
});

describe("findFinalised", () => {
  const rec = { Action: "game_finalised", StatusId: 100, Seq: 7, Ts: 5, Stats: { "1": 2, "2": 0 } };
  it("needs game_finalised with statusId 100", () => {
    expect(findFinalised([{ Action: "goal" }, rec])).toEqual({ seq: 7, ts: 5, p1Goals: 2, p2Goals: 0 });
    expect(findFinalised([{ ...rec, StatusId: 4 }])).toBeNull();
    expect(findFinalised([{ Action: "disconnected" }])).toBeNull();
  });
  it("maps goals to FPL home/away", () => {
    const f = findFinalised([rec])!;
    expect(homeAwayGoals(f, 1)).toEqual({ home: 2, away: 0 });
    expect(homeAwayGoals(f, 2)).toEqual({ home: 0, away: 2 });
  });
});
