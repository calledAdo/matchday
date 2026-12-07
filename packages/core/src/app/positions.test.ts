import { describe, expect, it } from "vitest";
import { costBasis, valuePosition, type Trade } from "./positions";

const t = (action: "buy" | "sell", usdc: number, shares: number, side: "yes" | "no" = "yes", pda = "p"): Trade => ({ marketPda: pda, specId: "s", side, action, usdc, shares, sig: "x", ts: 0 });

describe("costBasis", () => {
  it("sums buys", () => expect(costBasis([t("buy", 5, 9.5), t("buy", 5, 9)], "p", "yes")).toEqual({ cost: 10, shares: 18.5 }));
  it("sells reduce cost proportionally (average cost)", () => {
    const r = costBasis([t("buy", 10, 20), t("sell", 6, 10)], "p", "yes");
    expect(r.shares).toBe(10);
    expect(r.cost).toBeCloseTo(5, 12);
  });
  it("ignores other markets and sides", () => {
    expect(costBasis([t("buy", 5, 9, "no"), t("buy", 5, 9, "yes", "q")], "p", "yes")).toEqual({ cost: 0, shares: 0 });
  });
});

describe("valuePosition", () => {
  it("keeps unrecorded LP shares out of P&L", () => expect(valuePosition(15,"yes",0.5,5,null,10)).toEqual({value:7.5,pnl:null,pnlPct:null}));
  it("values at price and computes P&L", () => {
    const v = valuePosition(10, "yes", 0.6, 5);
    expect(v.value).toBeCloseTo(6, 12);
    expect(v.pnl).toBeCloseTo(1, 12);
    expect(v.pnlPct).toBeCloseTo(20, 10);
    expect(valuePosition(10, "no", 0.6, 5).value).toBeCloseTo(4, 12);
  });
  it("null P&L without cost; resolved pays 1 or 0", () => {
    expect(valuePosition(10, "yes", 0.6, null).pnl).toBeNull();
    expect(valuePosition(10, "yes", 0.6, 5, "yes").value).toBe(10);
    expect(valuePosition(10, "yes", 0.6, 5, "no").value).toBe(0);
  });
});
