import { describe, expect, it } from "vitest";
import { Phi, PhiInv, phi } from "./normal";

describe("Phi", () => {
  it("matches known values", () => {
    expect(Phi(0)).toBeCloseTo(0.5, 12);
    expect(Phi(1.96)).toBeCloseTo(0.9750021, 7);
    expect(Phi(1)).toBeCloseTo(0.8413447461, 9);
    expect(Phi(-2.5)).toBeCloseTo(0.0062096653, 9);
    expect(Phi(4)).toBeCloseTo(0.9999683288, 9);
    expect(Phi(-6)).toBeCloseTo(9.8658764503e-10, 16);
  });
  it("is symmetric", () => {
    for (const x of [0.1, 0.7, 1.5, 3.4, 3.6, 5]) expect(Phi(x) + Phi(-x)).toBeCloseTo(1, 12);
  });
  it("is monotonic and continuous across the 3.5 switch", () => {
    let prev = -1;
    for (let x = -8; x <= 8; x += 0.05) {
      const v = Phi(x);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
    expect(Math.abs(Phi(3.4999999) - Phi(3.5000001))).toBeLessThan(1e-9);
  });
  it("handles infinities", () => {
    expect(Phi(Infinity)).toBe(1);
    expect(Phi(-Infinity)).toBe(0);
  });
});

describe("phi", () => {
  it("peak value", () => expect(phi(0)).toBeCloseTo(0.3989422804, 10));
});

describe("PhiInv", () => {
  it("matches known values", () => {
    expect(PhiInv(0.975)).toBeCloseTo(1.959964, 6);
    expect(PhiInv(0.5)).toBeCloseTo(0, 12);
    expect(PhiInv(0.001)).toBeCloseTo(-3.0902323, 6);
  });
  it("round-trips with Phi", () => {
    for (const p of [1e-6, 0.01, 0.2, 0.5, 0.77, 0.99, 1 - 1e-6]) expect(Phi(PhiInv(p))).toBeCloseTo(p, 10);
  });
  it("is monotonic and antisymmetric", () => {
    expect(PhiInv(0.3)).toBeLessThan(PhiInv(0.4));
    expect(PhiInv(0.2)).toBeCloseTo(-PhiInv(0.8), 10);
  });
  it("edges", () => {
    expect(PhiInv(0)).toBe(-Infinity);
    expect(PhiInv(1)).toBe(Infinity);
    expect(PhiInv(1.5)).toBeNaN();
  });
});
