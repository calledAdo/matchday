// Pure mapping FPL fixture <-> TxLINE fixture: kickoff within +-10 min AND team names match (after normalisation).
import type { Fixture } from "@matchday/fpl/types";

export interface TxFixture {
  FixtureId: number;
  StartTime: number; // ms
  Participant1: string;
  Participant2: string;
  Participant1IsHome: boolean;
}

export interface FixtureMapping {
  fplFixtureId: number;
  txFixtureId: number;
  kickoff: string;
  home: string;
  away: string;
  /** TxLINE participant (1 or 2) that is the FPL home team: stat key 1/2 are P1/P2 goals */
  homeParticipant: 1 | 2;
}

/** Small manual alias table: normalised variants -> one canonical key. Extend when a fixture fails to map. */
const ALIASES: Record<string, string> = {
  "manchester utd": "man utd", "manchester united": "man utd", "man united": "man utd", "man utd": "man utd",
  "manchester city": "man city", "man city": "man city",
  "tottenham hotspur": "spurs", tottenham: "spurs", spurs: "spurs",
  "nottingham forest": "forest", "nottm forest": "forest", "nott m forest": "forest", forest: "forest",
  "hull city": "hull", hull: "hull",
  "coventry city": "coventry", coventry: "coventry",
  "ipswich town": "ipswich", ipswich: "ipswich",
  "leeds united": "leeds", leeds: "leeds",
  "newcastle united": "newcastle", "newcastle utd": "newcastle", newcastle: "newcastle",
  "brighton and hove albion": "brighton", "brighton hove albion": "brighton", brighton: "brighton",
  "wolverhampton wanderers": "wolves", wolverhampton: "wolves", wolves: "wolves",
  "west ham united": "west ham", "west ham": "west ham",
  "crystal palace": "palace", palace: "palace",
  "aston villa": "villa", villa: "villa",
  "sunderland afc": "sunderland", sunderland: "sunderland",
};

export function normalizeTeam(name: string): string {
  const n = name.toLowerCase().replace(/[.'’]/g, " ").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
  return ALIASES[n] ?? ALIASES[n.replace(/ (fc|afc)$/, "")] ?? n;
}

export const KICKOFF_TOLERANCE_MS = 10 * 60_000;

export interface MappingResult {
  mapped: FixtureMapping[];
  unmapped: { fplFixtureId: number; reason: string }[];
}

export function mapFixtures(fpl: Pick<Fixture, "id" | "kickoff_time" | "team_h" | "team_a">[], teamName: (id: number) => string, tx: TxFixture[]): MappingResult {
  const mapped: FixtureMapping[] = [];
  const unmapped: MappingResult["unmapped"] = [];
  const used = new Set<number>();
  for (const f of fpl) {
    if (!f.kickoff_time) {
      unmapped.push({ fplFixtureId: f.id, reason: "no kickoff time" });
      continue;
    }
    const ko = Date.parse(f.kickoff_time);
    const home = normalizeTeam(teamName(f.team_h));
    const away = normalizeTeam(teamName(f.team_a));
    const hit = tx.find((t) => {
      if (used.has(t.FixtureId) || Math.abs(t.StartTime - ko) > KICKOFF_TOLERANCE_MS) return false;
      const p1 = normalizeTeam(t.Participant1);
      const p2 = normalizeTeam(t.Participant2);
      return (p1 === home && p2 === away) || (p1 === away && p2 === home);
    });
    if (!hit) {
      unmapped.push({ fplFixtureId: f.id, reason: `no TxLINE fixture for ${teamName(f.team_h)} v ${teamName(f.team_a)} @ ${f.kickoff_time}` });
      continue;
    }
    used.add(hit.FixtureId);
    mapped.push({
      fplFixtureId: f.id,
      txFixtureId: hit.FixtureId,
      kickoff: f.kickoff_time,
      home: teamName(f.team_h),
      away: teamName(f.team_a),
      homeParticipant: normalizeTeam(hit.Participant1) === home ? 1 : 2,
    });
  }
  return { mapped, unmapped };
}
