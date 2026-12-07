// Shared contract between the curator backend (T6) and the UI rebuild (T7). Change only with the tech lead.

/** The 10 team-colour swatches a curator can pick (docs/OPEN_DESIGN_RECOLOR_PROMPT.md §3). */
export const SWATCHES = [
  { name: "Electric Blue", hex: "#2F6BFF", ink: "#FFFFFF" },
  { name: "Blaze Red", hex: "#D92B2B", ink: "#FFFFFF" },
  { name: "Tangerine", hex: "#FF6A1F", ink: "#0A0F05" },
  { name: "Amber", hex: "#FFB020", ink: "#0A0F05" },
  { name: "Pitch Green", hex: "#16C060", ink: "#0A0F05" },
  { name: "Teal", hex: "#0FB5A0", ink: "#0A0F05" },
  { name: "Sky", hex: "#4FB3FF", ink: "#0A0F05" },
  { name: "Violet", hex: "#8A5CFF", ink: "#0A0F05" },
  { name: "Claret", hex: "#B3284D", ink: "#FFFFFF" },
  { name: "Chalk White", hex: "#F4F6FF", ink: "#0A0F05" },
] as const;
export type SwatchHex = (typeof SWATCHES)[number]["hex"];

export type MatchupFormat = "duel" | "trio" | "five" | "xi";
/** Players per side; "uneven" duels/trios/fives may have 1..N per side, XI is exactly 11. */
export const FORMAT_MAX: Record<MatchupFormat, number> = { duel: 2, trio: 3, five: 5, xi: 11 };

export interface CuratedTeam {
  name: string; // <= 24 chars
  color: SwatchHex;
  away: SwatchHex; // used when the colours clash (right-hand team only)
  players: number[]; // FPL element ids
  captain?: number; // element id in `players`; counts x2
}

export interface Curator {
  id: string; // slug, e.g. "low-ownership-club"
  name: string;
  initials: string;
  avatar: string; // hex
  bio: string;
  featured: boolean;
  /** "house" is Matchday itself */
  house?: boolean;
}

/** Stored on the registry entry of a `curator_matchup` market. */
export interface MatchupMeta {
  curatorId: string;
  format: MatchupFormat;
  title?: string; // optional hook line, e.g. "The crowd's team. The underdog."
  a: CuratedTeam;
  b: CuratedTeam;
}

/** Body of POST /api/matchups (a curator submits; the keeper creates it on-chain). */
export interface MatchupSubmission extends MatchupMeta {
  gw: number;
}

export type SubmissionStatus = "pending" | "created" | "rejected";

export interface Submission extends MatchupSubmission { id: string; status: SubmissionStatus }
