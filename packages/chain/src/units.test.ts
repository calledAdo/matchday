import { BN } from "@anchor-lang/core";
import { describe, expect, it } from "vitest";
import { formatUsdc, rawToUsdc, usdcToRaw } from "./units";

describe("units", () => {
  it("usdcToRaw", () => {
    expect(usdcToRaw(5)).toBe(5_000_000n);
    expect(usdcToRaw("100")).toBe(100_000_000n);
    expect(usdcToRaw(0.1)).toBe(100_000n);
    expect(usdcToRaw(1.234567)).toBe(1_234_567n);
    expect(usdcToRaw("0.000001")).toBe(1n);
    expect(usdcToRaw(0)).toBe(0n);
  });
  it("rejects bad input", () => {
    expect(() => usdcToRaw("1.1234567")).toThrow();
    expect(() => usdcToRaw(-1)).toThrow();
    expect(() => usdcToRaw("abc")).toThrow();
  });
  it("rawToUsdc accepts bigint, number and BN", () => {
    expect(rawToUsdc(5_000_000n)).toBe(5);
    expect(rawToUsdc(1_500_000)).toBe(1.5);
    expect(rawToUsdc(new BN("123456789012"))).toBeCloseTo(123456.789012, 6);
  });
  it("round-trips and formats exactly", () => {
    for (const s of ["0", "1", "0.5", "123.456789"]) expect(formatUsdc(usdcToRaw(s))).toBe(s);
    expect(formatUsdc(-1_500_000n)).toBe("-1.5");
  });
  it("is safe above 2^53", () => {
    const big = 9_007_199_254_740_993_000_000n;
    expect(formatUsdc(big)).toBe("9007199254740993");
  });
});
