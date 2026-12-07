export type MarketKind =
  | "captain_clash"
  | "player_over"
  | "gw_average_over"
  | "gw_highest_over"
  | "league_matchup"
  | "manager_over"
  | "curator_matchup";

export type Circle = "global" | "league";

/** One side of a curator matchup: its players and optional captain (counts x2). */
export interface SideRef {
  players: number[];
  captain?: number;
}

/** How to resolve the market from FPL data once the GW's `data_checked` is true. */
export type Resolution =
  | { type: "player_points_compare"; gw: number; a: number; b: number; rule: "a_gt_b_strict"; source: "event_live.total_points" }
  | { type: "player_points_over"; gw: number; element: number; line: number; rule: "points_gt_line"; source: "event_live.total_points" }
  | { type: "event_field_over"; gw: number; field: "average_entry_score" | "highest_score"; line: number; rule: "value_gt_line"; source: "bootstrap.events" }
  | { type: "entry_points_compare"; gw: number; a: number; b: number; rule: "a_net_gt_b_net"; source: "entry_history.points - entry_history.event_transfers_cost" }
  | { type: "players_sum_compare"; gw: number; a: SideRef; b: SideRef; rule: "a_sum_gt_b_sum_strict"; source: "event_live.total_points" }
  | { type: "entry_points_over"; gw: number; entry: number; line: number; rule: "net_points_gt_line"; source: "entry_history.points - entry_history.event_transfers_cost" };

export interface MarketSpec {
  /** Stable, deterministic, e.g. `gw14:clash:351-430`. */
  id: string;
  kind: MarketKind;
  gw: number;
  circle: Circle;
  leagueId?: number;
  /** <= 64 bytes UTF-8. */
  question: string;
  /** Player element ids or manager entry ids. */
  subjects: number[];
  line?: number;
  fairProb: number;
  initialPriceBps: number;
  /** unix seconds */
  opensAt: number;
  /** unix seconds */
  endTs: number;
  resolution: Resolution;
}
