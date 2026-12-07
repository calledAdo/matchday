import { describe, expect, it } from "vitest";
import { DEVNET_GENESIS_HASH, IP_WINDOW_MS, checkEligibility, ipAllowed, isDevnet, type EligibilityInput } from "./policy";

const base: EligibilityInput = { isDevnet: true, walletIsKeeper: false, alreadyDripped: false, walletSol: 0, keeperSol: 5, ipOk: true };
const reason = (o: Partial<EligibilityInput>) => {
  const d = checkEligibility({ ...base, ...o });
  return d.ok ? "ok" : d.reason;
};

describe("gas policy", () => {
  it("devnet genesis only", () => {
    expect(isDevnet(DEVNET_GENESIS_HASH)).toBe(true);
    expect(isDevnet("5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d")).toBe(false); // mainnet-beta
  });
  it("devnet guard wins over everything", () => expect(reason({ isDevnet: false, walletSol: 0 })).toBe("not devnet"));
  it("eligible when poor, new, under limits", () => expect(reason({})).toBe("ok"));
  it("refuses the keeper itself", () => expect(reason({ walletIsKeeper: true })).toBe("invalid wallet"));
  it("one drip per wallet ever", () => expect(reason({ alreadyDripped: true })).toMatch(/already got/));
  it("only below 0.003 SOL", () => {
    expect(reason({ walletSol: 0.003 })).toBe("Already funded.");
    expect(reason({ walletSol: 0.0029 })).toBe("ok");
  });
  it("circuit breaker under 1 SOL", () => {
    expect(reason({ keeperSol: 0.99 })).toMatch(/paused/);
    expect(reason({ keeperSol: 1 })).toBe("ok");
  });
  it("IP limit: 3 per 24h, window slides", () => {
    const now = 1_000_000_000;
    expect(ipAllowed([now - 10, now - 20], now)).toBe(true);
    expect(ipAllowed([now - 10, now - 20, now - 30], now)).toBe(false);
    expect(ipAllowed([now - IP_WINDOW_MS - 1, now - 20, now - 30], now)).toBe(true);
    expect(reason({ ipOk: false })).toMatch(/Limit reached/);
  });
});
