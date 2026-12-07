import { describe, expect, it } from "vitest";
import type { Bootstrap, Fixture, FplElement, FplEvent } from "../fpl/types";
import { generateGlobalMarkets, globalCandidateIds } from "./global";
import { byteLength } from "./question";

const el = (id: number, name: string, type: 1 | 2 | 3 | 4, team: number, own: string, ep: string): FplElement => ({
  id, web_name: name, element_type: type, team, selected_by_percent: own, ep_next: ep, ep_this: ep, now_cost: 100, status: "a", chance_of_playing_next_round: null,
});
const events: FplEvent[] = [
  ...[1, 2, 3, 4].map((id, i) => ({ id, deadline_time: "x", is_current: false, is_next: false, finished: true, data_checked: true, average_entry_score: 45 + i * 5, highest_score: 110 + i * 10, most_captained: 1 })),
  { id: 5, deadline_time: "2026-12-05T11:00:00Z", is_current: false, is_next: true, finished: false, data_checked: false, average_entry_score: 0, highest_score: null, most_captained: null },
];
const bootstrap = {
  events,
  teams: [],
  element_types: [],
  elements: [
    el(1, "Haaland", 4, 1, "70.0", "7.0"),
    el(2, "Salah", 3, 2, "50.0", "6.5"),
    el(3, "Palmer", 3, 3, "40.0", "6.0"),
    el(4, "Saka", 3, 4, "35.0", "5.5"),
    el(5, "Raya", 1, 4, "30.0", "4.0"),
  ],
} as unknown as Bootstrap;
const fixtures = [
  { id: 1, event: 5, kickoff_time: "2026-12-05T12:30:00Z", team_h: 1, team_a: 2 },
  { id: 2, event: 5, kickoff_time: "2026-12-06T16:30:00Z", team_h: 3, team_a: 4 },
] as Fixture[];
const now = new Date("2026-12-03T10:00:00Z");

describe("generateGlobalMarkets", () => {
  const ms = generateGlobalMarkets({ bootstrap, fixtures, gw: 5, now, histories: new Map() });
  it("creates clashes, player_over, avg and highest", () => {
    const kinds = ms.map((m) => m.kind);
    expect(kinds.filter((k) => k === "captain_clash").length).toBeGreaterThanOrEqual(2);
    expect(kinds.filter((k) => k === "captain_clash").length).toBeLessThanOrEqual(3);
    expect(kinds).toContain("player_over");
    expect(kinds).toContain("gw_average_over");
    expect(kinds).toContain("gw_highest_over");
  });
  it("has unique deterministic ids, questions <= 64 bytes, prices in range", () => {
    expect(new Set(ms.map((m) => m.id)).size).toBe(ms.length);
    expect(ms.find((m) => m.kind === "captain_clash")?.id).toMatch(/^gw5:clash:\d+-\d+$/);
    for (const m of ms) {
      expect(byteLength(m.question)).toBeLessThanOrEqual(64);
      expect(m.initialPriceBps).toBeGreaterThanOrEqual(100);
      expect(m.initialPriceBps).toBeLessThanOrEqual(9900);
      expect(m.opensAt).toBe(Math.floor(now.getTime() / 1000));
      expect(m.endTs).toBeLessThanOrEqual(Date.parse("2026-12-06T18:25:00Z") / 1000);
      expect(m.endTs).toBeGreaterThan(Date.parse("2026-12-05T12:30:00Z") / 1000);
      if (m.kind === "captain_clash") expect(Math.abs(m.fairProb - 0.5)).toBeLessThanOrEqual(0.25);
    }
  });
  it("uses the average of finished GWs (57.5->line 52.5 with these events)", () => {
    const avg = ms.find((m) => m.kind === "gw_average_over")!;
    expect(avg.line).toBe(52.5);
  });
  it("excludes goalkeepers from clashes", () => {
    for (const m of ms.filter((x) => x.kind === "captain_clash")) expect(m.subjects).not.toContain(5);
  });
});

describe("playable candidates and player-market endTs", () => {
  it("excludes blank-GW teams, injured and doubtful players", () => {
    const b = {
      ...bootstrap,
      elements: [
        ...bootstrap.elements,
        { ...el(6, "Blank", 4, 9, "80.0", "9.0") }, // team 9 has no fixture
        { ...el(7, "Hurt", 4, 1, "80.0", "9.0"), status: "i" },
        { ...el(8, "Doubt", 4, 1, "80.0", "9.0"), chance_of_playing_next_round: 50 },
        { ...el(9, "Fine75", 3, 1, "80.0", "9.0"), chance_of_playing_next_round: 75 },
      ],
    } as unknown as Bootstrap;
    const ms = generateGlobalMarkets({ bootstrap: b, fixtures, gw: 5, now, histories: new Map() });
    const subjects = ms.flatMap((m) => (m.kind === "gw_average_over" || m.kind === "gw_highest_over" ? [] : m.subjects));
    for (const bad of [6, 7, 8]) expect(subjects).not.toContain(bad);
    expect(globalCandidateIds(b, fixtures)).toContain(9);
    expect(globalCandidateIds(b, fixtures)).not.toContain(6);
  });
  it("player markets end after the subjects' last fixture; GW-wide ones at GW end", () => {
    const ms = generateGlobalMarkets({ bootstrap, fixtures, gw: 5, now, histories: new Map() });
    const over = ms.find((m) => m.kind === "player_over")!; // Haaland, team 1 -> fixture 1 only
    expect(over.endTs).toBe(Date.parse("2026-12-05T14:25:00Z") / 1000);
    const gwEnd = Date.parse("2026-12-06T18:25:00Z") / 1000;
    expect(ms.find((m) => m.kind === "gw_average_over")!.endTs).toBe(gwEnd);
    const clash = ms.find((m) => m.kind === "captain_clash")!;
    expect(clash.endTs).toBeLessThanOrEqual(gwEnd);
  });
});

