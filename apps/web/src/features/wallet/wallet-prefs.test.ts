import { describe, expect, it } from "vitest";
import { devnetAckKey, hasDevnetAck, readWalletKind, setDevnetAck, writeWalletKind, type KV } from "./wallet-prefs";

function fake(): KV & { m: Map<string, string> } {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}
const broken: KV = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
};

describe("wallet kind", () => {
  it("defaults to the burner", () => {
    expect(readWalletKind(fake())).toBe("burner");
    expect(readWalletKind(null)).toBe("burner");
  });
  it("round-trips solflare and ignores junk", () => {
    const s = fake();
    writeWalletKind(s, "solflare");
    expect(s.m.get("matchday.walletKind")).toBe("solflare");
    expect(readWalletKind(s)).toBe("solflare");
    s.m.set("matchday.walletKind", "phantom");
    expect(readWalletKind(s)).toBe("burner");
  });
  it("survives a throwing storage", () => {
    expect(readWalletKind(broken)).toBe("burner");
    expect(() => writeWalletKind(broken, "solflare")).not.toThrow();
  });
});

describe("devnet ack", () => {
  it("is per address", () => {
    const s = fake();
    expect(hasDevnetAck(s, "A")).toBe(false);
    setDevnetAck(s, "A");
    expect(s.m.has(devnetAckKey("A"))).toBe(true);
    expect(devnetAckKey("A")).toBe("matchday.solflare.devnetAck.A");
    expect(hasDevnetAck(s, "A")).toBe(true);
    expect(hasDevnetAck(s, "B")).toBe(false);
  });
  it("is guarded", () => {
    expect(hasDevnetAck(broken, "A")).toBe(false);
    expect(() => setDevnetAck(broken, "A")).not.toThrow();
  });
});
