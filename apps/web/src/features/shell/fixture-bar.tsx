"use client";
import { useEffect, useState } from "react";
import { weekFixtures } from "./fixtures";
import type { MarketItem } from "@matchday/core/app/types";

export function FixtureBar({ gw, markets, deadline }: { gw: number; markets?: MarketItem[]; deadline?: string }) {
  const [fixtures, setFixtures] = useState<Awaited<ReturnType<typeof weekFixtures>>>([]);
  const [wire, setWire] = useState("");
  useEffect(() => {
    let current = true;
    let previous: Awaited<ReturnType<typeof weekFixtures>> = [];
    setFixtures([]);
    setWire("");
    async function refresh() {
      const next = await weekFixtures(gw).catch(() => null);
      if (!current || !next) return;
      const goal = next.find(game => previous.some(last => last.id === game.id && ((game.homeScore ?? 0) > (last.homeScore ?? 0) || (game.awayScore ?? 0) > (last.awayScore ?? 0))));
      if (goal) setWire(`Goal · ${goal.home} ${goal.homeScore}–${goal.awayScore} ${goal.away}`);
      previous = next;
      setFixtures(next);
    }
    void refresh();
    const timer = setInterval(refresh, 60000);
    return () => { current = false; clearInterval(timer); };
  }, [gw]);
  const moving = markets?.find(market => market.gw === gw && market.live?.priceYes != null && Math.abs(market.live.priceYes - market.initialPriceBps / 10000) >= .001);
  const when = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit" });
  const fallback = deadline && Date.parse(deadline) > Date.now() ? `Prices open. Team deadline ${when(deadline)}` : "Gameweek underway. Prices move with the games.";
  return <><div className="fixturebar"><strong className="eyebrow muted">The match centre</strong>{fixtures.map(game => {
    const started = game.homeScore != null;
    return <span className={`fixture ${game.status && game.status !== "FT" ? "active" : ""}`} key={game.id} title={game.kickoff ? new Date(game.kickoff).toLocaleString() : undefined}>
      <span className="fixture-teams">{game.home} {started ? <b>{game.homeScore}–{game.awayScore}</b> : <span className="muted">v</span>} {game.away}</span>
      <small className="fixture-when">{started ? (game.status || "FT") : game.kickoff ? when(game.kickoff) : "TBC"}</small>
    </span>;
  })}</div><div className="ticker"><span className="ticker-label">● Live wire</span><span className="ticker-window"><span className="ticker-content">{wire || (moving?.live?.priceYes != null ? `${moving.matchup?.title || moving.question} · ${(moving.live.priceYes * 100).toFixed(1)}¢` : fallback)}</span></span></div></>;
}
