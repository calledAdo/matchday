/**
 * VENDORED (burner wallet kit). Source: https://predict-pm-amm.dev/burner/useBurnerWallet.ts
 * Fetched: 2026-12-03. LOCAL EDITS: (1) connection uses retryFetch (429 backoff); (2) funding errors from the RPC
 * no longer leave status stuck: they set status "error" and retry after 6 s.
 */
"use client";
/**
 * React hook: a funded devnet burner wallet + a signing pm-AMM client.
 *
 *   const { client, publicKey, balances, status, error, refresh } = useBurnerWallet();
 *   await client?.send.swap(market, "usdcToYes", 5_000_000, minOut);
 *   refresh();
 *
 * See burner.ts for the DEVNET-ONLY caveat.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import {network} from '@matchday/chain/network';
import { Connection, Keypair } from "@solana/web3.js";
import { retryFetch } from "./retry-fetch";
import type { PmAmmClient } from "@pm-amm/sdk";
import {
  DEVNET,
  type Balances,
  createBurnerClient,
  ensureFunded,
  exportBurner,
  getBalances,
  importBurner,
  loadOrCreateBurner,
  resetBurner,
} from "./burner";

export type BurnerStatus = "loading" | "funding" | "ready" | "error";

export function useBurnerWallet(opts: { storageKey?: string; rpc?: string } = {}) {
  const { storageKey, rpc = DEVNET.rpc } = opts;
  const connection = useMemo(() => new Connection(rpc, { commitment: "confirmed", fetch: retryFetch }), [rpc]);
  const [keypair, setKeypair] = useState<Keypair | null>(null);
  const [balances, setBalances] = useState<Balances | null>(null);
  const [status, setStatus] = useState<BurnerStatus>("loading");
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  // localStorage only exists in the browser: create/load after mount (SSR-safe).
  useEffect(() => {if(network.playMoney) setKeypair(loadOrCreateBurner(storageKey));}, [storageKey]);

  const client: PmAmmClient | null = useMemo(
    () => (keypair ? createBurnerClient(connection, keypair) : null),
    [connection, keypair],
  );

  // Fund on first load (and whenever the wallet changes), if it is low.
  useEffect(() => {
    if (!keypair) return;
    let cancelled = false;
    setStatus("funding");
    let retry: ReturnType<typeof setTimeout> | undefined;
    ensureFunded(connection, keypair.publicKey).then(({ balances, fund }) => {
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
    }).catch((e: unknown) => {
      if (cancelled) return;
      setError(e instanceof Error ? e.message : String(e));
      setStatus("error");
      retry = setTimeout(() => setAttempt((n) => n + 1), 6000);
    });
    return () => {
      cancelled = true;
      if (retry) clearTimeout(retry);
    };
  }, [connection, keypair, attempt]);

  /** Re-read balances (call after a trade). */
  const refresh = useCallback(async () => {
    if (!keypair) return;
    try {
      setBalances(await getBalances(connection, keypair.publicKey));
    } catch {
      /* keep the last known balances */
    }
  }, [connection, keypair]);

  // Keypair.publicKey is a getter that returns a NEW PublicKey on every access:
  // returning it raw would re-run every effect that depends on it on every
  // render (an endless RPC loop). Memoize it on the keypair.
  const publicKey = useMemo(() => keypair?.publicKey ?? null, [keypair]);

  return {
    publicKey,
    client,
    connection,
    balances,
    status,
    error,
    refresh,
    /** Base58 secret, e.g. for a "copy my wallet" button. */
    exportKey: () => exportBurner(storageKey),
    /** Switch to an exported wallet (e.g. the same user on another device). */
    importKey: (secret: string) => setKeypair(importBurner(secret, storageKey)),
    /** Drop this wallet and start over with a new, freshly funded one. */
    reset: () => {
      resetBurner(storageKey);
      setKeypair(loadOrCreateBurner(storageKey));
    },
  };
}
