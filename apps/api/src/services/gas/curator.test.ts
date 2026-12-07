import { describe, expect, it } from "vitest";
import { curatorTopUp, TOPUP_BUFFER_LAMPORTS } from "./curator";

const base = { isDevnet: true, walletLamports: 8_000_000, neededLamports: 28_000_000, keeperLamports: 4e9, usedToday: 0 };

describe("curatorTopUp", () => {
  it("tops up the shortfall plus a fee buffer", () => expect(curatorTopUp(base)).toEqual({ ok: true, lamports: 20_000_000 + TOPUP_BUFFER_LAMPORTS }));
  it("does nothing when the wallet already covers it", () => expect(curatorTopUp({ ...base, walletLamports: 38_000_000 })).toEqual({ ok: true, lamports: 0 }));
  it("retains 0.01 SOL when the wallet already covers creation", () => expect(curatorTopUp({ ...base, walletLamports: 30_000_000 })).toEqual({ ok: true, lamports: 8_000_000 }));
  it("never runs off devnet", () => expect(curatorTopUp({ ...base, isDevnet: false }).ok).toBe(false));
  it("caps the size", () => expect(curatorTopUp({ ...base, neededLamports: 90_000_000 }).ok).toBe(false));
  it("limits per day", () => expect(curatorTopUp({ ...base, usedToday: 3 }).ok).toBe(false));
  it("keeps a keeper reserve", () => expect(curatorTopUp({ ...base, keeperLamports: 1e9 }).ok).toBe(false));
});
