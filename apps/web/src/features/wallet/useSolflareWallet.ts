"use client";
/** Connection + funding + client for the optional Solflare wallet. See solflare.ts for the "only signs" rule. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Connection, PublicKey } from "@solana/web3.js";
import { WalletReadyState } from "@solana/wallet-adapter-base";
import type { SolflareWalletAdapter } from "@solana/wallet-adapter-solflare";
import type { PmAmmClient } from "@pm-amm/sdk";
import { type Balances, ensureFunded, getBalances } from "./burner";
import { createSolflareAdapter, createSolflareClient } from "./solflare";

export type SolflareStatus = "idle" | "connecting" | "funding" | "ready" | "error";

function msg(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  return m && m !== "undefined" ? m : "Could not connect to Solflare.";
}

export function useSolflareWallet(connection: Connection, onDisconnected: () => void) {
  const adapterRef = useRef<SolflareWalletAdapter | null>(null);
  const [publicKey, setPublicKey] = useState<PublicKey | null>(null);
  const [signer, setSigner] = useState<SolflareWalletAdapter | null>(null);
  const [balances, setBalances] = useState<Balances | null>(null);
  const [status, setStatus] = useState<SolflareStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const cb = useRef(onDisconnected);
  useEffect(() => {
    cb.current = onDisconnected;
  }, [onDisconnected]);

  const getAdapter = useCallback(() => {
    if (adapterRef.current) return adapterRef.current;
    const a = createSolflareAdapter();
    a.on("connect", (pk) => {
      setBalances(null);
      setStatus("funding");
      setPublicKey(pk);
    });
    a.on("disconnect", () => {
      setPublicKey(null);
      setSigner(null);
      setBalances(null);
      setStatus("idle");
      cb.current();
    });
    a.on("error", () => {}); // surfaced by connect()'s own rejection
    adapterRef.current = a;
    return a;
  }, []);

  /** Open Solflare (extension, or the web wallet when it is not installed). Resolves true on success. */
  const connect = useCallback(async (): Promise<boolean> => {
    setError(null);
    setStatus("connecting");
    try {
      const a = getAdapter();
      await a.connect();
      if (!a.publicKey) throw new Error("Solflare did not return an address.");
      setSigner(a);
      setPublicKey(a.publicKey);
      return true;
    } catch (e) {
      setStatus("error");
      setError(msg(e));
      return false;
    }
  }, [getAdapter]);

  /** Reconnect a remembered session without opening the web wallet: only if the extension is present. */
  const restore = useCallback(async (): Promise<boolean> => {
    const a = getAdapter();
    if (a.readyState !== WalletReadyState.Installed) {
      await new Promise<void>((resolve) => {
        const done = () => {
          a.off("readyStateChange", done);
          clearTimeout(t);
          resolve();
        };
        const t = setTimeout(done, 1500);
        a.on("readyStateChange", done);
      });
    }
    if (a.readyState !== WalletReadyState.Installed) return false;
    return connect();
  }, [getAdapter, connect]);

  const disconnect = useCallback(async () => {
    const a = adapterRef.current;
    setPublicKey(null);
    setSigner(null);
    setBalances(null);
    setStatus("idle");
    setError(null);
    try {
      await a?.disconnect();
    } catch {
      /* already gone */
    }
  }, []);

  // Fund on connect (same faucet as the burner).
  useEffect(() => {
    if (!publicKey) return;
    let cancelled = false;
    setStatus("funding");
    ensureFunded(connection, publicKey)
      .then(({ balances, fund }) => {
        if (cancelled) return;
        setBalances(balances);
        const empty = balances.sol === 0 || balances.usdc === 0;
        if (fund && !fund.funded && empty) {
          setError(fund.reason);
          setStatus("error");
        } else {
          setError(null);
          setStatus("ready");
        }
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setError(msg(e));
        setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [connection, publicKey]);

  const refresh = useCallback(async () => {
    if (!publicKey) return;
    try {
      const next = await getBalances(connection, publicKey);
      if (adapterRef.current?.publicKey?.equals(publicKey)) setBalances(next);
    } catch {
      /* keep last */
    }
  }, [connection, publicKey]);

  const client: PmAmmClient | null = useMemo(
    () => (publicKey && signer ? createSolflareClient(connection, publicKey, signer) : null),
    [connection, publicKey, signer],
  );

  return { publicKey, client, balances, status, error, connect, restore, disconnect, refresh };
}
