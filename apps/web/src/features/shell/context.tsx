"use client";
import { createContext, useContext } from "react";
import type { MarketItem } from "@matchday/core/app/types";
import type { Curator } from "@matchday/core/curators/types";

export interface Player {
  price:number; id: number; web_name: string; team_short: string; position: string;
  team_colors: [string, string]; has_fixture: boolean;
}
export interface MatchCentre {
  gw: number; search: string; markets: MarketItem[]; loading: boolean; marketError: boolean;
  players: Player[]; ownerProfile?: Curator; profilesReady:boolean; refreshProfiles:()=>Promise<void>; canCurate:boolean; curators: Curator[]; following: string[];
  follow: (id: string) => void;
  trade: (market: MarketItem, side: "yes" | "no", tab?: "buy" | "sell") => void;
}
export const Centre = createContext<MatchCentre | null>(null);
export function useCentre() { return useContext(Centre)!; }
