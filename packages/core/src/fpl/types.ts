// Only the fields Matchday uses are typed; the index signature keeps the rest accessible.
export type Passthrough = { [key: string]: unknown };

export type ElementType = 1 | 2 | 3 | 4; // 1=GK 2=DEF 3=MID 4=FWD

export interface FplEvent extends Passthrough {
  id: number;
  name?: string;
  deadline_time: string;
  is_current: boolean;
  is_next: boolean;
  finished: boolean;
  data_checked: boolean;
  average_entry_score: number;
  highest_score: number | null;
  most_captained: number | null;
}

export interface FplTeam extends Passthrough {
  id: number;
  name: string;
  short_name: string;
}

export interface FplElement extends Passthrough {
  id: number;
  web_name: string;
  element_type: ElementType;
  team: number;
  selected_by_percent: string;
  ep_next: string | null;
  ep_this: string | null;
  now_cost: number;
  status?: string;
  chance_of_playing_next_round?: number | null;
}

export interface FplElementTypeInfo extends Passthrough {
  id: number;
  singular_name_short: string;
}

export interface Bootstrap extends Passthrough {
  events: FplEvent[];
  teams: FplTeam[];
  elements: FplElement[];
  element_types: FplElementTypeInfo[];
}

export interface Fixture extends Passthrough {
  id: number;
  event: number | null;
  kickoff_time: string | null;
  team_h: number;
  team_a: number;
  team_h_score?: number | null;
  team_a_score?: number | null;
  finished?: boolean;
}

export interface LiveElement extends Passthrough {
  id: number;
  stats: { total_points: number; minutes: number } & Passthrough;
}
export interface EventLive extends Passthrough {
  elements: LiveElement[];
}

export interface EventStatus extends Passthrough {
  status: ({ bonus_added: boolean; date: string; event: number; points: string } & Passthrough)[];
  leagues: string;
}

export interface EntryLeague extends Passthrough {
  id: number;
  name: string;
  entry_rank?: number | null;
}
export interface Entry extends Passthrough {
  id: number;
  name: string;
  player_first_name?: string;
  player_last_name?: string;
  leagues: { classic: EntryLeague[]; h2h: EntryLeague[] } & Passthrough;
}

export interface EntryPick extends Passthrough {
  element: number;
  position?: number;
  multiplier: number;
  is_captain: boolean;
  is_vice_captain?: boolean;
}
export interface EntryPicks extends Passthrough {
  entry_history: { event: number; points: number; event_transfers_cost: number } & Passthrough;
  active_chip: string | null;
  picks: EntryPick[];
}

export interface EntryHistory extends Passthrough {
  current: ({ event: number; points: number; total_points: number } & Passthrough)[];
  chips: ({ name: string; event: number } & Passthrough)[];
}

export interface ElementHistoryRow extends Passthrough {
  round: number;
  total_points: number;
  minutes: number;
}
export interface ElementSummary extends Passthrough {
  history: ElementHistoryRow[];
}
