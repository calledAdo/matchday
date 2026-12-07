"use client";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { PublicKey } from "@solana/web3.js";
import { useCallback,useEffect,useMemo,useState } from "react";
import { useMarkets,usePoll } from "../shell/hooks";
import { useReadClient,useWallet } from "../shell/providers";
import { marketLabels } from "@matchday/core/app/market-meta";
import { costBasis,valuePosition } from "@matchday/core/app/positions";
import type {Trade} from '@matchday/core/app/positions';
export interface Position {
  gw: number;
  specId: string;
  marketPda: string;
  title: string;
  sideLabel: string;
  side: "yes" | "no";
  shares: number;
  value: number;
  pnl: number | null;
  pnlPct: number | null;
  claimable: boolean;
  settled: boolean;
  settling: boolean;
  averageCost: number|null;
  won: boolean;
}

export function usePositions() {
  const wallet = useWallet();
  const readClient = useReadClient();


  const { data, loading } = useMarkets("all");
  const [snapshot, setSnapshot] = useState<{ owner: string; tokens: Map<string, number> } | null>(null);
  const address = wallet.publicKey?.toBase58();
  const indexed=usePoll<{trades:Trade[]}>(address?`/api/wallets/${address}/trades`:null);
  const balances = snapshot && snapshot.owner === address ? snapshot.tokens : null;



  const pk = wallet.publicKey;
  const loadBalances = useCallback(async () => {
    if (!pk) return;
    try {
      // ONE RPC call: every SPL token account the wallet owns
      const r = await wallet.connection.getParsedTokenAccountsByOwner(pk, { programId: TOKEN_PROGRAM_ID });
      setSnapshot({ owner: pk.toBase58(), tokens: new Map(r.value.map((a) => [a.account.data.parsed.info.mint as string, Number(a.account.data.parsed.info.tokenAmount.uiAmountString ?? 0)])) });
    } catch {
      /* keep last */
    }
  }, [pk, wallet.connection]);
  useEffect(() => {
    loadBalances();
    const t = setInterval(() => document.visibilityState === "visible" && loadBalances(), 15_000);
    return () => clearInterval(t);
  }, [loadBalances]);

  const positions = useMemo<Position[]>(() => {
    if (!address || !data || !balances) return [];
    const trades = indexed.data?.trades ?? [];
    const out: Position[] = [];
    for (const m of data.markets) {
      const pda = new PublicKey(m.marketPda);
      const labels = marketLabels(m.kind, m.question, m.gw,m.matchup);
      for (const side of ["yes", "no"] as const) {
        const mint = (side === "yes" ? readClient.yesMint(pda) : readClient.noMint(pda)).toBase58();
        const shares = balances.get(mint) ?? 0;
        if (shares <= 0) continue;
        const winner = m.live?.winningSide ?? m.resolved?.side ?? null;
        const { cost, shares: recordedShares } = costBasis(trades, m.marketPda, side);
        const v = valuePosition(shares, side, m.live?.priceYes ?? 0.5, cost > 0 ? cost : null, winner, recordedShares);
        out.push({
          gw: m.gw, specId: m.specId, marketPda: m.marketPda, title: labels.title, side, sideLabel: side === "yes" ? labels.yes : labels.no, shares, ...v,
          settling: !winner && (!!m.proposal || Date.now() >= m.endTs*1000), averageCost: v.pnl===null?null:cost/shares,
          settled: !!winner, won: winner === side, claimable: winner === side,
        });
      }
    }
    return out;
  }, [data, balances, readClient, address, indexed.data]);

  return {positions,loading:loading||!balances,loadBalances,balances,data,trades:indexed.data?.trades ?? []};
}
