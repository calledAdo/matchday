/** Pure, storage-injected helpers for the wallet choice and the one-time "switch Solflare to devnet" card. */
export type WalletKind = "burner" | "solflare";

export const WALLET_KIND_KEY = "matchday.walletKind";
export const devnetAckKey = (address: string) => `matchday.solflare.devnetAck.${address}`;

/** The subset of Storage we use, so tests can pass a fake. */
export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

/** Stored choice; anything unknown (or a throwing storage) means the burner. */
export function readWalletKind(s: KV | null | undefined): WalletKind {
  try {
    return s?.getItem(WALLET_KIND_KEY) === "solflare" ? "solflare" : "burner";
  } catch {
    return "burner";
  }
}

export function writeWalletKind(s: KV | null | undefined, kind: WalletKind): void {
  try {
    s?.setItem(WALLET_KIND_KEY, kind);
  } catch {
    /* storage blocked: the choice just isn't remembered */
  }
}

export function hasDevnetAck(s: KV | null | undefined, address: string): boolean {
  try {
    return s?.getItem(devnetAckKey(address)) === "1";
  } catch {
    return false;
  }
}

export function setDevnetAck(s: KV | null | undefined, address: string): void {
  try {
    s?.setItem(devnetAckKey(address), "1");
  } catch {
    /* ignore */
  }
}

/** Browser localStorage, or null when unavailable (SSR, blocked). */
export function browserStorage(): KV | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}
