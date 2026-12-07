// Pure "is FPL data final?" rules.
export interface StatusRow {
  date: string;
  event: number;
  bonus_added: boolean;
}

export interface ReadinessInput {
  kind: "player" | "global" | "entry";
  eventDataChecked: boolean;
  statusRows: StatusRow[];
  gw: number;
  /** UTC kickoff dates (YYYY-MM-DD) of the fixtures this market depends on */
  fixtureDates: string[];
}

export interface Readiness {
  ready: boolean;
  why: string;
}

/**
 * Global GW markets and entry markets need event.data_checked. Player markets are ready once bonus points are
 * added for every date they depend on (event-status), or data_checked (event-status drops past gameweeks).
 */
export function dataReady(i: ReadinessInput): Readiness {
  if (i.eventDataChecked) return { ready: true, why: "data_checked" };
  if (i.kind !== "player") return { ready: false, why: "waiting for data_checked" };
  const rows = i.statusRows.filter((r) => r.event === i.gw);
  const missing = [...new Set(i.fixtureDates)].filter((d) => !rows.some((r) => r.date === d && r.bonus_added));
  return missing.length === 0 && i.fixtureDates.length > 0 ? { ready: true, why: "bonus_added on all fixture dates" } : { ready: false, why: `bonus pending: ${missing.join(", ") || "no fixtures"}` };
}

export const kindClass = (kind: string): "player" | "global" | "entry" =>
  kind === "captain_clash" || kind === "player_over" || kind === "curator_matchup" ? "player" : kind === "gw_average_over" || kind === "gw_highest_over" ? "global" : "entry";
