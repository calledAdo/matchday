import { describe, expect, it } from "vitest";
import { friendlyError } from "./errors";

describe("friendlyError", () => {
  it("maps known errors", () => {
    expect(friendlyError(new Error("custom program error: 6007 SlippageExceeded"))).toBe("Price moved, try again.");
    expect(friendlyError(new Error("MarketExpired"))).toBe("Trading closed.");
    expect(friendlyError("weird")).toMatch(/Something went wrong/);
  });
});
