"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useBurnerWallet } from "../wallet/useBurnerWallet";
import {network} from '@matchday/chain/network';
import { useSolflareWallet } from "../wallet/useSolflareWallet";
import { browserStorage, hasDevnetAck, setDevnetAck, readWalletKind, writeWalletKind, type WalletKind } from "../wallet/wallet-prefs";
import { readOnlyClient } from "@matchday/chain/client";
import { Connection } from "@solana/web3.js";

// ---------------------------------------------------------------- wallet
type BurnerWallet = ReturnType<typeof useBurnerWallet>;
/** Burner status plus "needs_sol": funded with mUSDC but no SOL for network fees (the pm-AMM faucet gives 0 SOL today). */
export type Wallet = Omit<BurnerWallet, "status"> & {
  status: BurnerWallet["status"] | "needs_sol";
  /** Which wallet is active. The burner ("Play wallet") is the default. */
  kind: WalletKind;
  /** Connect Solflare (opens its popup / web wallet). Resolves true on success. */
  connect: () => Promise<boolean>;
  /** Disconnect Solflare and fall back to the burner. */
  disconnect: () => Promise<void>;
  /** A Solflare connect is in flight. */
  connecting: boolean;
  /** Last Solflare connect/funding problem, if any. */
  connectError: string | null;
};
export const MIN_SOL_FOR_TX = 0.003;
const WalletCtx = createContext<Wallet | null>(null);
export const useWallet = () => {
  const w = useContext(WalletCtx);
  if (!w) throw new Error("WalletProvider missing");
  return w;
};

const RPC = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || undefined;

// ---------------------------------------------------------------- toasts
interface Toast {
  id: number;
  text: string;
  href?: string;
  kind: "ok" | "err";
}
const ToastCtx = createContext<(t: Omit<Toast, "id">) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

// ---------------------------------------------------------------- FPL entry
export interface Team {
  name: string;
  manager: string;
}
interface EntryState {
  ready: boolean;
  entryId: number | null;
  skipped: boolean;
  team: Team | null;
  save(id: number, team: Team): void;
  skip(): void;
  clear(): void;
}
const EntryCtx = createContext<EntryState | null>(null);
export const useEntry = () => {
  const e = useContext(EntryCtx);
  if (!e) throw new Error("EntryProvider missing");
  return e;
};

const K_ID = "matchday.entryId";
const K_SKIP = "matchday.skipped";
const K_TEAM = "matchday.team";
const safe = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
  del: (k: string) => {
    try {
      localStorage.removeItem(k);
    } catch {}
  },
};

// ---------------------------------------------------------------- shared connection
const ConnCtx = createContext<Connection | null>(null);
export const useConnection = () => useContext(ConnCtx)!;
export const useReadClient = () => {
  const c = useConnection();
  return useMemo(() => readOnlyClient(c), [c]);
};

export function Providers({ children }: { children: ReactNode }) {
  const burner = useBurnerWallet({ storageKey: "matchday", rpc: RPC });
  const [kind, setKind] = useState<WalletKind>(network.playMoney?'burner':'solflare');
  const fallBack = useCallback(() => {
    if(!network.playMoney) return;
    setKind("burner");
    writeWalletKind(browserStorage(), "burner");
  }, []);
  const sf = useSolflareWallet(burner.connection, fallBack);
  const sfRestore = sf.restore;
  const restoreAttempt = useRef<Promise<boolean> | null>(null);
  // remembered Solflare choice: reconnect quietly if the extension is there, else fall back to the burner
  useEffect(() => {
    if (readWalletKind(browserStorage()) !== "solflare") return;
    setKind("solflare");
    let active = true;
    restoreAttempt.current ??= sfRestore().catch(() => false);
    restoreAttempt.current.then((ok) => { if (active && !ok) fallBack(); });
    return () => { active = false; };
  }, [sfRestore, fallBack]);
  const sfConnect = sf.connect;
  const connect = useCallback(async () => {
    const ok = await sfConnect();
    if (ok) {
      setKind("solflare");
      writeWalletKind(browserStorage(), "solflare");
    }
    return ok;
  }, [sfConnect]);
  const sfDisconnect = sf.disconnect;
  const disconnect = useCallback(async () => {
    fallBack();
    await sfDisconnect();
  }, [fallBack, sfDisconnect]);

  const raw: BurnerWallet =
    kind === "solflare"
      ? {
          ...burner,
          publicKey: sf.publicKey,
          client: sf.client,
          balances: sf.balances,
          status: sf.status === "ready" ? "ready" : sf.status === "error" ? "error" : sf.status === "funding" ? "funding" : "loading",
          error: sf.error,
          refresh: sf.refresh,
          exportKey: () => null,
          importKey: () => {},
          reset: () => {},
        }
      : burner;
  // derive an accurate status from real balances (the vendored hook reports "error" when SOL is 0)
  const derived: BurnerWallet | (Omit<BurnerWallet, "status"> & { status: "needs_sol" }) = raw.balances
    ? raw.balances.sol >= MIN_SOL_FOR_TX && raw.balances.usdc > 0
      ? { ...raw, status: "ready", error: null }
      : raw.balances.sol < MIN_SOL_FOR_TX
        ? { ...raw, status: "needs_sol" }
        : raw
    : raw;
  const wallet: Wallet = { ...derived, kind, connect, disconnect, connecting: sf.status === "connecting", connectError: kind === "solflare" || sf.status === "error" ? sf.error : null };
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);
  const push = useCallback((t: Omit<Toast, "id">) => {
    const id = ++seq.current;
    setToasts((x) => [...x, { ...t, id }]);
    setTimeout(() => setToasts((x) => x.filter((y) => y.id !== id)), t.kind === "ok" ? 8000 : 6000);
  }, []);

  const [entry, setEntry] = useState<Pick<EntryState, "ready" | "entryId" | "skipped" | "team">>({ ready: false, entryId: null, skipped: false, team: null });
  useEffect(() => {
    const id = Number(safe.get(K_ID));
    let team: Team | null = null;
    try {
      team = JSON.parse(safe.get(K_TEAM) ?? "null");
    } catch {}
    setEntry({ ready: true, entryId: Number.isInteger(id) && id > 0 ? id : null, skipped: safe.get(K_SKIP) === "1", team });
  }, []);
  const state: EntryState = {
    ...entry,
    save: (id, team) => {
      safe.set(K_ID, String(id));
      safe.set(K_TEAM, JSON.stringify(team));
      safe.del(K_SKIP);
      setEntry({ ready: true, entryId: id, skipped: false, team });
    },
    skip: () => {
      safe.set(K_SKIP, "1");
      setEntry((e) => ({ ...e, skipped: true }));
    },
    clear: () => {
      safe.del(K_ID);
      safe.del(K_TEAM);
      safe.del(K_SKIP);
      setEntry({ ready: true, entryId: null, skipped: false, team: null });
    },
  };

  // one automatic request for starter SOL per wallet (server enforces devnet + limits); the explainer stays as fallback
  const [dismissed, setDismissed] = useState<string | null>(null);
  const gasAsked = useRef<string | null>(null);
  const addr = wallet.publicKey?.toBase58() ?? null;
  useEffect(() => {
    if (!network.gasDrip || wallet.status !== "needs_sol" || !addr || gasAsked.current === addr) return;
    gasAsked.current = addr;
    fetch("/api/gas", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: addr }) })
      .then((r) => r.json())
      .then((j: { ok?: boolean }) => (j.ok ? raw.refresh() : undefined))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wallet.status, addr]);

  return (
    <WalletCtx.Provider value={wallet}>
      <ConnCtx.Provider value={wallet.connection}>
        <EntryCtx.Provider value={state}>
          <ToastCtx.Provider value={push}>
            <Gate>{children}</Gate>
            {network.playMoney && kind === "solflare" && addr && dismissed !== addr && !hasDevnetAck(browserStorage(), addr) && (
              <aside className="panel fixed bottom-20 right-4 z-50 max-w-xs p-4">
                <p>Matchday runs on Solana devnet with play money. In Solflare: ⚙ Settings → Network → Devnet.</p>
                <button className="btn" onClick={() => { setDevnetAck(browserStorage(), addr); setDismissed(addr); }}>I&apos;ve switched</button>
                <button className="btn" onClick={() => { setDevnetAck(browserStorage(), addr); setDismissed(addr); }}>Not now</button>
              </aside>
            )}
            <div className="pointer-events-none fixed inset-x-0 top-14 z-50 mx-auto flex max-w-[480px] flex-col gap-2 px-4" aria-live="polite">
              {toasts.map((t) => (
                <div key={t.id} className={`pointer-events-auto rounded-xl border px-4 py-3 text-sm shadow-lg ${t.kind === "ok" ? "border-yes/40 bg-surface-2" : "border-no/50 bg-surface-2"}`}>
                  <span className={t.kind === "ok" ? "text-yes" : "text-no"}>{t.text}</span>
                  {t.href && (
                    <a href={t.href} target="_blank" rel="noreferrer" className="ml-2 underline text-text">View on Solscan</a>
                  )}
                </div>
              ))}
            </div>
          </ToastCtx.Provider>
        </EntryCtx.Provider>
      </ConnCtx.Provider>
    </WalletCtx.Provider>
  );
}

/** No forced onboarding: curator markets need no FPL team. Linking one is optional (Me → Link your team). */
function Gate({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
