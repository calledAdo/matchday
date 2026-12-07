// Pure helpers that derive display metadata from a registry entry (specId + question).
import type { MatchupMeta } from "../curators/types";
import type { MarketKind } from "../markets/types";

export interface Subjects {
  players: number[];
  entries: number[];
}

/** specIds: gw14:clash:68-411 | gw14:player_over:411 | gw14:matchup:L99:11-12 | gw14:manager_over:L99:11 | gw14:gw_avg:53.5 */
export function parseSubjects(specId: string): Subjects {
  const parts = specId.split(":");
  const kind = parts[1];
  const ids = (s: string) => s.split("-").map(Number).filter((n) => Number.isInteger(n));
  if (kind === "clash") return { players: ids(parts[2] ?? ""), entries: [] };
  if (kind === "player_over") return { players: ids(parts[2] ?? ""), entries: [] };
  if (kind === "matchup") return { players: [], entries: ids(parts[3] ?? "") };
  if (kind === "manager_over") return { players: [], entries: ids(parts[3] ?? "") };
  return { players: [], entries: [] };
}

/** "GW14: Haaland over 5.5 pts?" -> 5.5 ; "GW14: average over 53.5?" -> 53.5 */
export function parseLine(question: string): number | null {
  const m = /over (\d+(?:\.\d+)?)/.exec(question);
  return m ? Number(m[1]) : null;
}

export const gwOfSpec = (specId: string): number | null => {
  const m = /^gw(\d+):/.exec(specId);
  return m ? Number(m[1]) : null;
};

export interface Labels {
  title: string;
  /** What YES means, short (button/bar). */
  yes: string;
  no: string;
  /** Plain-English rule. */
  rules: string;
  tag: string;
}

const KIND_TAG: Record<MarketKind, string> = {
  captain_clash: "CAPTAIN CLASH",
  player_over: "PLAYER",
  gw_average_over: "THE WHOLE GAME",
  gw_highest_over: "THE WHOLE GAME",
  league_matchup: "MATCHUP",
  manager_over: "MANAGER",
  curator_matchup: "CURATED",
};

export function marketLabels(kind: MarketKind, question: string, gw: number, matchup?: Pick<MatchupMeta, "a" | "b"> & Partial<Pick<MatchupMeta,"format">>): Labels {
  const body = question.replace(/^GW\d+:\s*/, "").replace(/\?$/, "");
  const settle = `Settles after FPL confirms bonus points for GW${gw}.`;
  const tag = KIND_TAG[kind];
  if (kind === "captain_clash") {
    const m = /^(.+) outscores (.+)$/.exec(body);
    const [a, b] = m ? [m[1], m[2]] : ["Player A", "Player B"];
    return {
      tag, title: body + "?", yes: a, no: b,
      rules: `${a} wins if they score more FPL points than ${b} in GW${gw}. A tie goes to ${b}. ${settle}`,
    };
  }
  if (kind === "curator_matchup") {
    const m = /^(.+?) vs (.+)$/.exec(body);
    const a = matchup?.a.name ?? m?.[1] ?? "Team A";
    const b = matchup?.b.name ?? m?.[2] ?? "Team B";
    return {
      tag, title: body, yes: a, no: `${b} or tie`,
      rules: `${a} wins if they score more FPL points than ${b} in GW${gw}: the sum of each team's players' points, ${matchup?.format === "duel" ? "one player per side." : "with the captain counted twice."} Players on both teams count on both sides. A player who doesn't play scores 0. A tie goes to ${b}. ${settle}`,
    };
  }
  if (kind === "league_matchup") {
    const m = /^(.+) beats (.+)$/.exec(body);
    const [a, b] = m ? [m[1], m[2]] : ["Manager A", "Manager B"];
    return {
      tag, title: body + "?", yes: a, no: b,
      rules: `${a} wins if they finish GW${gw} with more points than ${b}, after transfer hits. A tie goes to ${b}. ${settle}`,
    };
  }
  const line = parseLine(question);
  // display layer only: registry and on-chain names stay as created
  const gwTitle = kind === "gw_average_over" ? `GW average over ${line}?` : kind === "gw_highest_over" ? `Top GW score over ${line}?` : null;
  const over = line !== null ? `Over ${line}` : "Yes";
  const under = line !== null ? `Under ${line}` : "No";
  if (kind === "player_over") {
    const name = /^(.+?) over/.exec(body)?.[1] ?? "The player";
    return { tag, title: body + "?", yes: over, no: under, rules: `${over} wins if ${name} scores more than ${line} FPL points in GW${gw}. Otherwise ${under} wins. ${settle}` };
  }
  if (kind === "gw_average_over") {
    return { tag, title: gwTitle ?? body + "?", yes: over, no: under, rules: `${over} wins if the official GW${gw} average score is above ${line}. Otherwise ${under} wins. ${settle}` };
  }
  if (kind === "gw_highest_over") {
    return { tag, title: gwTitle ?? body + "?", yes: over, no: under, rules: `${over} wins if the highest GW${gw} score anywhere is above ${line}. Otherwise ${under} wins. ${settle}` };
  }
  const name = /^(.+?) over/.exec(body)?.[1] ?? "The manager";
  return { tag, title: body + "?", yes: over, no: under, rules: `${over} wins if ${name} scores more than ${line} points in GW${gw}, after transfer hits. Otherwise ${under} wins. ${settle}` };
}
