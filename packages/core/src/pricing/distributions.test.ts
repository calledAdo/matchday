import { describe, expect, it } from "vitest";
import {
  gwAverageDistribution,
  managerDistribution,
  matchupDistribution,
  playerDistribution,
  pointsPerPlayedRound,
  type Dist,
} from "./distributions";

const row = (round: number, total_points: number, minutes = 90) => ({ round, total_points, minutes });

describe("pointsPerPlayedRound", () => {
  it("sums double gameweek rows and drops unplayed rounds", () => {
    expect(pointsPerPlayedRound([row(1, 5), row(2, 3), row(2, 7), row(3, 0, 0)])).toEqual([5, 10]);
  });
});

describe("playerDistribution", () => {
  it("uses ep as the mean when provided", () => {
    expect(playerDistribution([row(1, 2), row(2, 12)], 7.2, 4).mu).toBe(7.2);
  });
  it("falls back to shrunk historical mean without ep", () => {
    const d = playerDistribution([row(1, 10), row(2, 10)], null, 3);
    expect(d.mu).toBeCloseTo((2 * 10 + 5 * 3.8) / 7, 10);
  });
  it("uses the position prior sd with no history, and floors at 1.5", () => {
    expect(playerDistribution([], 5, 1).sd).toBe(2.5);
    expect(playerDistribution([], 5, 4).sd).toBe(3.6);
    const flat = Array.from({ length: 30 }, (_, i) => row(i + 1, 2));
    expect(playerDistribution(flat, 2, 1).sd).toBeGreaterThanOrEqual(1.5);
  });
  it("shrinks sample sd toward the prior (k=5)", () => {
    const hist = [row(1, 0), row(2, 10), row(3, 0), row(4, 10)]; // sample sd ~5.77
    const s = Math.sqrt(((0 - 5) ** 2 * 4) / 3);
    expect(playerDistribution(hist, 5, 3).sd).toBeCloseTo((4 * s + 5 * 3.3) / 9, 10);
  });
  it("treats a double gameweek round as one (summed) observation", () => {
    const a = playerDistribution([row(1, 4), row(1, 6), row(2, 10)], 5, 3);
    const b = playerDistribution([row(1, 10), row(2, 10)], 5, 3);
    expect(a.sd).toBeCloseTo(b.sd, 12);
  });
});

describe("managerDistribution", () => {
  const dists = new Map<number, Dist>([
    [1, { mu: 6, sd: 3 }],
    [2, { mu: 4, sd: 2 }],
    [3, { mu: 5, sd: 4 }],
  ]);
  it("applies captain x2, ignores bench (multiplier 0)", () => {
    const d = managerDistribution(
      [{ element: 1, multiplier: 2 }, { element: 2, multiplier: 1 }, { element: 3, multiplier: 0 }],
      dists,
    );
    expect(d.mu).toBe(2 * 6 + 4);
    expect(d.sd).toBeCloseTo(Math.sqrt(4 * 9 + 4), 12);
  });
  it("triple captain x3", () => {
    const d = managerDistribution([{ element: 1, multiplier: 3 }], dists);
    expect(d.mu).toBe(18);
    expect(d.sd).toBeCloseTo(9, 12);
  });
  it("bench boost: bench players with multiplier 1 count", () => {
    const d = managerDistribution([{ element: 1, multiplier: 2 }, { element: 3, multiplier: 1 }], dists);
    expect(d.mu).toBe(17);
  });
  it("skips unknown players unless a fallback is given", () => {
    expect(managerDistribution([{ element: 99, multiplier: 1 }], dists).mu).toBe(0);
    expect(managerDistribution([{ element: 99, multiplier: 2 }], dists, { mu: 3, sd: 1 }).mu).toBe(6);
  });
});

describe("gwAverageDistribution", () => {
  const ev = (finished: boolean, avg: number, hi: number | null) => ({ finished, average_entry_score: avg, highest_score: hi });
  it("uses only finished GWs", () => {
    const r = gwAverageDistribution([ev(true, 50, 120), ev(true, 60, 140), ev(false, 0, null)]);
    expect(r.average.mu).toBe(55);
    expect(r.highest.mu).toBe(130);
  });
  it("floors sd at 8 and 10", () => {
    const r = gwAverageDistribution([ev(true, 50, 120), ev(true, 51, 121)]);
    expect(r.average.sd).toBe(8);
    expect(r.highest.sd).toBe(10);
  });
  it("computes sample sd above the floor", () => {
    const r = gwAverageDistribution([ev(true, 35, 100), ev(true, 70, 160)]);
    expect(r.average.sd).toBeCloseTo(Math.sqrt(2 * 17.5 ** 2), 10);
  });
});

describe("matchupDistribution", () => {
  const dists = new Map<number, Dist>([
    [1, { mu: 6, sd: 3 }],
    [2, { mu: 4, sd: 2 }],
    [3, { mu: 5, sd: 4 }],
  ]);
  const pk = (element: number, multiplier: number) => ({ element, multiplier });
  it("identical teams: mu 0 and sd floored at 1", () => {
    const t = [pk(1, 2), pk(2, 1), pk(3, 1)];
    expect(matchupDistribution(t, t, dists)).toEqual({ mu: 0, sd: 1 });
  });
  it("shared captain cancels", () => {
    const d = matchupDistribution([pk(1, 2), pk(2, 1)], [pk(1, 2), pk(3, 1)], dists);
    expect(d.mu).toBe(4 - 5);
    expect(d.sd).toBeCloseTo(Math.sqrt(4 + 16), 12); // not including player 1 at all
  });
  it("A captains X, B only owns X: coefficient 1 on X", () => {
    const d = matchupDistribution([pk(1, 2)], [pk(1, 1)], dists);
    expect(d.mu).toBe(6);
    expect(d.sd).toBeCloseTo(3, 12);
  });
  it("bench (multiplier 0) players are ignored", () => {
    const d = matchupDistribution([pk(1, 1), pk(2, 0)], [pk(1, 1)], dists);
    expect(d).toEqual({ mu: 0, sd: 1 });
  });
  it("has lower variance than treating the managers as independent", () => {
    const a = [pk(1, 2), pk(2, 1)];
    const b = [pk(1, 2), pk(3, 1)];
    const ind = Math.hypot(managerDistribution(a, dists).sd, managerDistribution(b, dists).sd);
    expect(matchupDistribution(a, b, dists).sd).toBeLessThan(ind);
  });
});
