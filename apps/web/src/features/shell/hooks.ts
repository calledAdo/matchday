"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { MarketItem, MarketsPayload } from "@matchday/core/app/types";
import type { GwState } from "@matchday/core/app/gw-state";
import { useEntry } from "./providers";

/** Poll a JSON endpoint; pauses while the tab is hidden; keeps the last good data. */
export function usePoll<T>(url: string | null, intervalMs = 15_000) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const urlRef = useRef(url);
  urlRef.current = url;

  const load = useCallback(async () => {
    const u = urlRef.current;
    if (!u) return;
    try {
      const r = await fetch(u);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
      if (urlRef.current === u) {
        setData(j as T);
        setError(null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setData(null);
    setLoading(!!url);
    if (!url) return;
    load();
    const t = setInterval(() => document.visibilityState === "visible" && load(), intervalMs);
    const onVis = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [url, intervalMs, load]);

  return { data, error, loading, refresh: load };
}

export interface GwStateResp {
  gw: number;
  state: GwState;
  deadline: string;
  firstKickoff: string | null;
  estimatedEnd: string | null;
  hasMarkets: boolean;
  now: string;
}

export const useGwState = (gw: number | "auto") => usePoll<GwStateResp>(`/api/gw/${gw}/state`, 30_000);
export const useMarkets = (gw: number | "all" | null) => usePoll<MarketsPayload>(gw === null ? null : `/api/markets?gw=${gw}`, 15_000);

/** Ticking clock (1 s) offset-corrected against the server's `now`. */
export function useNow(serverNow?: string) {
  const [offset, setOffset] = useState(0);
  const [, tick] = useState(0);
  useEffect(() => {
    if (serverNow) setOffset(Date.parse(serverNow) - Date.now());
  }, [serverNow]);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return Date.now() + offset;
}

export interface MyTeam {
  /** element -> role */
  players: Map<number, { captain: boolean }>;
  /** e.g. "GW13" when we fell back to the previous GW's team */
  basedOn: string | null;
}

/** The user's most recent available picks for `gw` (falls back to gw-1 while picks are hidden). */
export function useMyTeam(gw: number | null): MyTeam | null {
  const { entryId } = useEntry();
  const [team, setTeam] = useState<MyTeam | null>(null);
  useEffect(() => {
    setTeam(null);
    if (!entryId || !gw) return;
    let off = false;
    (async () => {
      for (const g of [gw, gw - 1]) {
        if (g < 1) break;
        try {
          const r = await fetch(`/api/fpl/entry/${entryId}/picks/${g}`);
          const j = await r.json();
          if (j.picks) {
            if (!off) setTeam({ players: new Map(j.picks.map((p: { element: number; is_captain: boolean }) => [p.element, { captain: p.is_captain }])), basedOn: g === gw ? null : `GW${g}` });
            return;
          }
        } catch {}
      }
    })();
    return () => {
      off = true;
    };
  }, [entryId, gw]);
  return team;
}

/** Personal chip text for a market, or null. */
export function personalChip(m: MarketItem, team: MyTeam | null, entryId: number | null): string | null {
  for (const s of m.subjects) {
    if (s.type === "entry" && s.id === entryId) return "Your team";
    if (s.type === "player" && team?.players.has(s.id)) {
      const cap = team.players.get(s.id)!.captain;
      const base = cap ? `${s.name} is your captain ©` : `${s.name} is in your team`;
      return team.basedOn ? `${base} · based on your ${team.basedOn} team` : base;
    }
  }
  return null;
}

const HKEY = (id: string) => `matchday.hist.${id}`;
export function usePriceHistory(id:string, price:number|null, createdAt?:string, openingBps?:number):[number,number][] {
  type Point=[number,number];
  const [history,setHistory]=useState<{id:string;points:Point[]}|null>(null);
  useEffect(()=>{
    const controller=new AbortController();
    try {
      const cache:unknown=JSON.parse(localStorage.getItem(HKEY(id))??'null');
      if(Array.isArray(cache)&&cache.every(point=>Array.isArray(point)&&point.length===2&&point.every(Number.isFinite)))setHistory({id,points:cache as Point[]});
    } catch {}
    fetch(`/api/markets/${encodeURIComponent(id)}/history`,{signal:controller.signal}).then(async response=>{
      if(!response.ok)return;
      const {points}=await response.json() as {points:Point[]};
      if(controller.signal.aborted)return;
      setHistory({id,points});
      try {localStorage.setItem(HKEY(id),JSON.stringify(points));}catch{}
    }).catch(()=>{});
    return ()=>controller.abort();
  },[id]);
  const points=new Map(history?.id===id?history.points:[]);
  if(createdAt && openingBps!=null)points.set(Date.parse(createdAt),openingBps/10000);
  if(price!==null)points.set(Date.now(),price);
  return [...points].sort(([left],[right])=>left-right);
}
