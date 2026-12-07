"use client";
import { network } from '@matchday/chain/network';
import Link from "next/link";
import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import type { MarketAccount } from "@pm-amm/sdk";
import { capitalPhi } from "@pm-amm/sdk/math";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { friendlyError } from "@matchday/core/app/errors";
import { marketLabels } from "@matchday/core/app/market-meta";
import { recordTrade } from "../wallet/trades";
import { SOLFLARE_HINT, isSolflareSignFailure } from "../wallet/solflare-errors";
import type { MarketItem } from "@matchday/core/app/types";
import { explorerTx } from "@matchday/chain/config";
import { marketState, minOutput, quoteSwap } from "@matchday/chain/pm-amm-helpers";
import { formatUsdc, rawToUsdc, usdcToRaw } from "@matchday/chain/units";
import { useReadClient, useToast, useWallet } from "../shell/providers";
import { fmt } from "../shell/ui";

type Side = "yes" | "no";
const PRESETS = [5, 10, 25, 50];

async function tokenBalance(conn: import("@solana/web3.js").Connection, mint: PublicKey, owner: PublicKey): Promise<number> {
  try {
    const r = await conn.getTokenAccountBalance(getAssociatedTokenAddressSync(mint, owner));
    return Number(r.value.uiAmountString ?? 0);
  } catch {
    return 0;
  }
}

export function SolNeeded({ address }: { address: string }) {
  if (!network.gasDrip) return <p role="status">Your wallet needs SOL for network fees.</p>;
  return (
    <div className="mt-4 rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm" role="status">
      <p className="text-warn">Your play wallet needs a few cents of devnet SOL to pay network fees.</p>
      <p className="mt-1 break-all text-xs text-muted">{address}</p>
      <div className="mt-2 flex gap-2">
        <button onClick={() => navigator.clipboard?.writeText(address)} className="rounded-lg border border-line px-3 py-1.5 text-xs">Copy address</button>
        <a href="https://faucet.solana.com" target="_blank" rel="noreferrer" className="rounded-lg border border-line px-3 py-1.5 text-xs underline">Get devnet SOL</a>
      </div>
    </div>
  );
}

const sessionClaims=new Map<string,{owner:string;amount:number;sig:string}>();

export function TradePanel(props: Parameters<typeof WalletTicket>[0]) {
  const wallet = useWallet();
  return <WalletTicket key={wallet.publicKey?.toBase58()} {...props}/>;
}

function WalletTicket({ m, initialSide, onClose, onTraded, initialTab = "buy" }: { m: MarketItem; initialSide: Side; onClose: () => void; onTraded?: () => void; initialTab?: "buy" | "sell" }) {
  const wallet = useWallet();
  const readClient = useReadClient();
  const toast = useToast();
  const labels = marketLabels(m.kind, m.question, m.gw, m.matchup);
  const market = useMemo(() => new PublicKey(m.marketPda), [m.marketPda]);

  const [tab, setTab] = useState<"buy" | "sell">(initialTab);
  const [side, setSide] = useState<Side>(initialSide);
  const [amount, setAmount] = useState("10");
  const [acct, setAcct] = useState<MarketAccount | null>(null);
  const [held, setHeld] = useState<{ yes: number; no: number }>({ yes: 0, no: 0 });
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    const overflow = document.body.style.overflow;
    element?.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      element?.close();
      document.body.style.overflow = overflow;
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, []);
  const [confirmation, setConfirmation] = useState<{sig:string;text:string} | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const a = await readClient.fetchMarket(market);
      setAcct(a);
      if (wallet.publicKey && a) {
        const [yes, no] = await Promise.all([
          tokenBalance(wallet.connection, a.yesMint, wallet.publicKey),
          tokenBalance(wallet.connection, a.noMint, wallet.publicKey),
        ]);
        setHeld({ yes, no });
      }
    } catch {
      /* keep last good account */
    }
  }, [readClient, market, wallet.connection, wallet.publicKey]);

  useEffect(() => {
    reload();
    const t = setInterval(() => document.visibilityState === "visible" && reload(), 15_000);
    return () => clearInterval(t);
  }, [reload]);

  const resolved = acct?.resolved ?? m.live?.resolved ?? !!m.resolved;
  const winner = acct ? (acct.winningSide === 1 ? "yes" : acct.winningSide === 2 ? "no" : null) : (m.live?.winningSide ?? null);
  const endTs = acct?.endTs.toNumber() ?? m.live?.endTs ?? m.endTs;
  const closed = resolved || endTs * 1000 <= Date.now();
  const sideLabel = side === "yes" ? labels.yes : labels.no;
  const holding = held[side];

  // ---- quote
  const parsed = useMemo(() => {
    try {
      const n = Number(amount);
      if (!amount.trim() || !(n > 0)) return null;
      return usdcToRaw(amount.trim());
    } catch {
      return null;
    }
  }, [amount]);

  const quote = useMemo(() => {
    if (!acct || closed || parsed === null) return null;
    try {
      const dir = tab === "buy" ? (side === "yes" ? "usdcToYes" : "usdcToNo") : side === "yes" ? "yesToUsdc" : "noToUsdc";
      const now = Math.floor(Date.now() / 1000);
      const state = marketState(acct, now);
      const q = quoteSwap(acct, dir, Number(parsed), now);
      if (q.out <= 0) return null;
      const shares = tab === 'buy' ? q.out : Number(parsed);
      const spread = side === 'yes' ? state.y - state.x : state.x - state.y;
      const chance = capitalPhi((spread + (tab === 'buy' ? shares : -shares)) / state.lEff);
      const spot = side === 'yes' ? state.price : 1 - state.price;
      const execution = tab === 'buy' ? (Number(parsed) - q.fee) / shares : (q.out + q.fee) / shares;
      const impact = spot > 0 ? Math.abs(execution / spot - 1) * 100 : null;
      return { q, dir, chance, execution, impact } as const;
    } catch {
      return null;
    }
  }, [acct, closed, parsed, tab, side]);

  const usdcBal = wallet.balances?.usdc ?? Number.POSITIVE_INFINITY; // unknown balance: do not block
  const amt = parsed === null ? 0 : rawToUsdc(parsed);
  const insufficient = tab === "buy" ? amt > usdcBal : amt > holding + 1e-9;

  async function submit() {
    if (!wallet.publicKey || !wallet.client || !quote || parsed === null) return;
    setBusy(true);
    setErr(null);
    setConfirmation(null);
    try {
      const sig = await wallet.client.send.swap(market, quote.dir, Number(parsed), minOutput(quote.q));
      let outHuman = quote.q.out / 1e6;
      let proceeds = '';
      if (tab === 'sell') {
        const receipt = await wallet.connection.getParsedTransaction(sig, {commitment:'confirmed',maxSupportedTransactionVersion:0}).catch(()=>null);
        const owner = wallet.publicKey.toBase58();
        const mint = wallet.client.collateralMint.toBase58();
        const balance = (rows: NonNullable<NonNullable<typeof receipt>['meta']>['postTokenBalances']) =>
          rows?.find(row => row.owner === owner && row.mint === mint)?.uiTokenAmount.amount;
        const before = balance(receipt?.meta?.preTokenBalances);
        const after = balance(receipt?.meta?.postTokenBalances);
        if (after !== undefined && before !== undefined) {
          outHuman = Number(BigInt(after) - BigInt(before)) / 1e6;
          proceeds = ` for ${fmt(outHuman)} ${network.currency}`;
        } else proceeds = ` for approximately ${fmt(outHuman)} ${network.currency} (quote)`;
      }
      setConfirmation({sig, text: `${tab === "buy" ? "Bought" : "Sold"} ${fmt(tab === "buy" ? outHuman : amt)} ${sideLabel}${proceeds}`});
      recordTrade(wallet.publicKey.toBase58(), { marketPda: m.marketPda, specId: m.specId, side, action: tab, usdc: tab === "buy" ? amt : outHuman, shares: tab === "buy" ? outHuman : amt, sig, ts: Date.now() });
      toast({ kind: "ok", text: tab === "buy" ? `Bought ${fmt(outHuman)} shares of ${sideLabel}.` : `Sold ${fmt(amt)} ${sideLabel}${proceeds}.`, href: explorerTx(sig) });
      await Promise.all([reload(), wallet.refresh()]);
      setAmount(tab === "buy" ? "10" : "");
      onTraded?.();
    } catch (e) {
      const msg = friendlyError(e);
      setErr(wallet.kind === "solflare" && isSolflareSignFailure(e) ? SOLFLARE_HINT : msg);
      toast({ kind: "err", text: msg });
    } finally {
      setBusy(false);
    }
  }

  const receiptKey=`${wallet.publicKey}:${market}`;
  const [receipt,setReceipt]=useState(()=>sessionClaims.get(receiptKey));
  async function claim() {
    if (!wallet.client) return;
    setBusy(true);
    setErr(null);
    try {
      const sig = await wallet.client.send.claimWinnings(market);
      const claimed={owner:String(wallet.publicKey),amount:winning,sig};
      sessionClaims.set(receiptKey,claimed);setReceipt(claimed);
      onTraded?.();
      toast({ kind: "ok", text: `You claimed ${fmt(winning)} ${network.currency}.`, href: explorerTx(sig) });
      await Promise.all([reload(), wallet.refresh()]);
    } catch (e) {
      const msg = friendlyError(e);
      setErr(wallet.kind === "solflare" && isSolflareSignFailure(e) ? SOLFLARE_HINT : msg);
      toast({ kind: "err", text: msg });
    } finally {
      setBusy(false);
    }
  }

  const winning = resolved && winner ? held[winner] : 0;
  const priceYes = acct ? marketState(acct).price : m.live?.priceYes ?? null;
  const out = quote ? quote.q.out / 1e6 : 0;

  return (
    <dialog ref={dialog} className="trade-dialog border border-line bg-surface" role="dialog" aria-modal="true" aria-labelledby="trade-title"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => {
        if (event.target !== event.currentTarget) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
      }}>
        <div className="flex items-start justify-between gap-3">
          <div><h2 id="trade-title" className="display text-xl leading-tight">{resolved ? "Claim winnings" : "Back your side"}</h2><p>{m.matchup?.title||labels.title}</p></div>
          <button onClick={onClose} className="rounded-full bg-surface-2 px-3 py-1 text-sm text-muted" aria-label="Close">Close</button>
        </div>

        <div className="my-3"><div className="row between small"><span>{labels.yes} {fmt((priceYes ?? m.initialPriceBps/10000)*100,1)}%</span><span>{labels.no} {fmt((1-(priceYes ?? m.initialPriceBps/10000))*100,1)}%</span></div>
          <progress className="w-full" aria-label={`${labels.yes} chance`} max={1} value={priceYes ?? m.initialPriceBps/10000}/></div>
        {confirmation ? <section><h3 role="status">{confirmation.text}</h3><a href={explorerTx(confirmation.sig)}>View transaction</a><div className="row"><Link href="/me" onClick={onClose}>View in Me</Link><button className="btn" onClick={onClose}>Done</button></div></section> : resolved ? (
          <div className="mt-4 space-y-3">
            <p className="rounded-xl border border-line bg-surface-2 p-3 text-sm">Settled: <b className="text-text">{winner === "yes" ? labels.yes : labels.no}</b> won.</p>
            {winning > 0 ? (
              <button onClick={claim} disabled={busy} className="trade-cta w-full rounded-xl py-3.5 font-bold">
                {busy ? "Claiming…" : `Claim ${fmt(winning)} ${network.currency}`}
              </button>
            ) : receipt?.owner===String(wallet.publicKey) ? <p>You claimed {fmt(receipt.amount)} {network.currency}. <a href={explorerTx(receipt.sig)}>View transaction</a></p> : <p className="text-sm text-muted">Nothing to claim for this wallet.</p>}
          </div>
        ) : (
          <>
            <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-bg p-1" role="tablist" aria-label="Buy or sell">
              {(["buy", "sell"] as const).map((t) => (
                <button key={t} role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setErr(null); setAmount(t === "buy" ? "10" : ""); }} disabled={t === "sell" && held.yes + held.no <= 0}
                  className="trade-tab rounded-lg py-2 text-sm font-semibold capitalize disabled:opacity-30">{t}</button>
              ))}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              {(["yes", "no"] as const).map((s) => {
                const on = side === s;
                return (
                  <button key={s} onClick={() => setSide(s)} aria-pressed={on}
                    className="trade-side rounded-xl border px-3 py-3 text-left">
                    <div className="text-sm">{s === "yes" ? labels.yes : labels.no}</div>{on && <small>✓ Selected</small>}
                    <div className="num text-xl">
                      {priceYes == null ? "--" : ((s === "yes" ? priceYes : 1 - priceYes) * 100).toFixed(1)}¢
                    </div>
                    {held[s] > 0 && <div className="text-[11px] text-muted">You hold {fmt(held[s])}</div>}
                  </button>
                );
              })}
            </div>

            {wallet.status === "needs_sol" && <SolNeeded address={wallet.publicKey?.toBase58() ?? ""} />}
            {closed ? (
              <p className="mt-4 rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm text-warn">Trading closed · settling</p>
            ) : (
              <>
                <div className="mt-4">
                  <label htmlFor="amt" className="text-xs text-muted">{tab === "buy" ? `Amount · ${network.currency}` : `Shares of ${sideLabel} to sell`}</label>
                  <input id="amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
                    className="num mt-1 w-full rounded-xl border border-line bg-bg px-4 py-3 text-3xl outline-none focus:border-accent" />
                  <div className="mt-2 flex gap-2">
                    {tab === 'buy' && <button className="num flex-1 rounded-lg border border-line py-2 text-sm text-muted" disabled={!Number.isFinite(usdcBal)} onClick={() => setAmount(String(usdcBal))}>Max</button>}
                    {tab === "buy"
                      ? PRESETS.map((p) => (
                          <button key={p} onClick={() => setAmount(String(p))} className={`num flex-1 rounded-lg border py-2 text-sm ${Number(amount) === p ? "border-accent text-accent" : "border-line text-muted"}`}>{fmt(p)}</button>
                        ))
                      : [0.25, 0.5, 1].map((f) => (
                          <button key={f} onClick={() => setAmount(formatUsdc(usdcToRaw((Math.floor(holding * f * 1e6) / 1e6).toFixed(6))))} className="num flex-1 rounded-lg border border-line py-2 text-sm text-muted">{f === 1 ? "All" : `${f * 100}%`}</button>
                        ))}
                  </div>
                </div>

                <div className="mt-4 min-h-[64px] rounded-xl bg-bg p-3 text-sm" aria-live="polite">
                  {!acct ? <span className="text-muted">Loading price…</span> : !quote ? <span className="text-muted">Enter an amount.</span> : tab === "buy" ? (
                    <><p className="row between"><span>Shares</span><b>{out.toFixed(2)}</b></p><p className="row between"><span>Total spend</span><b>{amt.toFixed(2)} {network.currency}</b></p><strong>To win if {sideLabel} wins · {out.toFixed(2)} {network.currency}</strong></>
                  ) : (
                    <>
                      <div>You receive <b className="num text-text">{fmt(out)} {network.currency}</b></div>
                      <div className="mt-1 text-xs text-muted">Fee included. Sells {fmt(amt)} {sideLabel} shares.</div>
                    </>
                  )}
                </div>
                {quote && <div className="space-y-1 text-sm"><p className="row between"><span>Average execution price</span><b>{(quote.execution * 100).toFixed(1)}¢</b></p><p className="row between"><span>Price impact</span><b>{quote.impact?.toFixed(2) ?? '—'}%</b></p><p className="row between"><span>New chance after trade</span><b>{(quote.chance * 100).toFixed(1)}%</b></p><p className="row between"><span>Trading fee</span><b>{(quote.q.fee / 1e6).toFixed(2)} {network.currency}</b></p>{quote.impact !== null && quote.impact > 5 && <p className="text-warn">High price impact. Consider a smaller trade.</p>}</div>}

                {err && <p role="alert" className="mt-3 text-sm text-no">{err}</p>}
                <button onClick={submit} disabled={busy || !quote || insufficient || !wallet.client || wallet.status !== "ready"}
                  className="trade-cta mt-4 w-full rounded-xl py-3.5 text-base font-bold active:scale-[0.99]">
                  {busy ? "Confirming…" : insufficient ? (tab === "buy" ? `Not enough ${network.currency}` : "Not enough shares") : wallet.status === "needs_sol" ? "Needs devnet SOL for fees" : wallet.status !== "ready" ? "Setting up wallet…" : tab === "buy" ? `Buy ${sideLabel} for ${fmt(amt)}` : `Sell ${fmt(amt)} ${sideLabel}`}
                </button>
              </>
            )}
          </>
        )}
    </dialog>
  );
}
