import { describe, expect, it } from "vitest";
import { chooseLine, probAOutscoresB, probOverLine, toBps } from "./probability";

describe("toBps", () => {
  it("rounds and clamps to [100, 9900]", () => {
    expect(toBps(0.5)).toBe(5000);
    expect(toBps(0.12344)).toBe(1234);
    expect(toBps(0)).toBe(100);
    expect(toBps(0.001)).toBe(100);
    expect(toBps(1)).toBe(9900);
    expect(toBps(0.999)).toBe(9900);
    expect(Number.isInteger(toBps(0.33333))).toBe(true);
  });
  it("rejects NaN", () => expect(() => toBps(NaN)).toThrow());
});

describe("chooseLine", () => {
  it("always ends in .5 and is within 0.5 of mu", () => {
    for (const mu of [0, 0.2, 4.99, 5, 5.01, 52.49, 52.5, 53, 127.3, -1.2]) {
      const l = chooseLine(mu);
      expect(Math.abs(l % 1)).toBeCloseTo(0.5, 12);
      expect(Math.abs(l - mu)).toBeLessThanOrEqual(0.5 + 1e-12);
    }
    expect(chooseLine(52.5)).toBe(52.5);
    expect(chooseLine(52.9)).toBe(52.5);
  });
});

describe("probAOutscoresB", () => {
  it("leaves tie mass: P(A>B)+P(B>A) < 1, and swapping is consistent", () => {
    const ab = probAOutscoresB(6, 3, 5, 3);
    const ba = probAOutscoresB(5, 3, 6, 3);
    expect(ab + ba).toBeLessThan(1);
    expect(1 - ab - ba).toBeGreaterThan(0.05); // sizeable chance of a tie
    expect(ab).toBeGreaterThan(ba);
  });
  it("equal players are slightly below 50%", () => {
    expect(probAOutscoresB(5, 3, 5, 3)).toBeLessThan(0.5);
  });
  it("is symmetric under relabelling (mirror of equal means)", () => {
    expect(probAOutscoresB(7, 2, 4, 3)).toBeCloseTo(probAOutscoresB(7, 2, 4, 3), 12);
    // P(A>B) with (muA,muB) equals P(B>A) with swapped args
    expect(probAOutscoresB(7, 2, 4, 3)).toBeCloseTo(probAOutscoresB(-4, 3, -7, 2), 12);
  });
});

describe("probOverLine", () => {
  it("is 50% at the mean and monotone in the line", () => {
    expect(probOverLine(52.5, 12, 52.5)).toBeCloseTo(0.5, 12);
    expect(probOverLine(52.5, 12, 60.5)).toBeLessThan(probOverLine(52.5, 12, 50.5));
  });
});
