import { describe, expect, it } from "vitest";
import { KEEPER_RESERVE_USDC, PLAY_MONEY_USDC, checkPlayMoney, type PlayMoneyInput } from "./policy";

const base: PlayMoneyInput = { isDevnet: true, walletIsKeeper: false, alreadyFunded: false, walletUsdc: 0, keeperUsdc: 500, keeperSol: 2, ipOk: true };
const reason = (o: Partial<PlayMoneyInput>) => {
  const d = checkPlayMoney({ ...base, ...o });
  return d.ok ? "ok" : d.reason;
};

describe("play money policy", () => {
  it("devnet guard wins over everything", () => expect(reason({ isDevnet: false, alreadyFunded: true })).toBe("not devnet"));
  it("eligible when empty, new, under limits", () => expect(reason({})).toBe("ok"));
  it("refuses the keeper itself", () => expect(reason({ walletIsKeeper: true })).toBe("invalid wallet"));
  it("one top-up per wallet ever", () => expect(reason({ alreadyFunded: true })).toMatch(/already got/));
  it("only below 10 mUSDC", () => {
    expect(reason({ walletUsdc: 10 })).toBe("Already funded.");
    expect(reason({ walletUsdc: 9.99 })).toBe("ok");
  });
  it("per-IP limit", () => expect(reason({ ipOk: false })).toMatch(/Limit reached/));
  it("never dips the keeper below its reserve", () => {
    expect(reason({ keeperUsdc: KEEPER_RESERVE_USDC + PLAY_MONEY_USDC })).toBe("ok");
    expect(reason({ keeperUsdc: KEEPER_RESERVE_USDC + PLAY_MONEY_USDC - 0.01 })).toMatch(/refilling/);
  });
  it("pauses when the keeper is low on SOL", () => expect(reason({ keeperSol: 0.1 })).toMatch(/refilling/));
});
