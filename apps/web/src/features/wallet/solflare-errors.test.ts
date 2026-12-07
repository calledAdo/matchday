import { describe, expect, it } from "vitest";
import { isSolflareSignFailure } from "./solflare-errors";

describe("isSolflareSignFailure", () => {
  it("matches adapter sign errors and user rejections", () => {
    const e = new Error("User rejected the request.");
    e.name = "WalletSignTransactionError";
    expect(isSolflareSignFailure(e)).toBe(true);
    expect(isSolflareSignFailure(new Error("User rejected the request."))).toBe(true);
    expect(isSolflareSignFailure({ message: "wrapped", error: { message: "User declined" } })).toBe(true);
  });
  it("ignores real failures", () => {
    expect(isSolflareSignFailure(new Error("custom program error: 6007 SlippageExceeded"))).toBe(false);
    expect(isSolflareSignFailure(new Error("MarketExpired"))).toBe(false);
    expect(isSolflareSignFailure(new Error("Attempt to debit an account but found no record of a prior credit"))).toBe(false);
    expect(isSolflareSignFailure("nope")).toBe(false);
    expect(isSolflareSignFailure(null)).toBe(false);
  });
});
