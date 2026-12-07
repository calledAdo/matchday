// Pure: find the final-result record in a TxLINE scores feed. "Finished" = Action game_finalised, StatusId 100.
export interface ScoreRecord {
  Action?: string;
  StatusId?: number;
  Seq?: number;
  Ts?: number;
  Stats?: Record<string, number>;
}

export interface Finalised {
  seq: number;
  ts: number;
  /** stat keys 1 / 2: participant 1 / participant 2 total goals */
  p1Goals: number;
  p2Goals: number;
}

export function findFinalised(records: ScoreRecord[]): Finalised | null {
  const r = records.find((x) => x.Action === "game_finalised" && x.StatusId === 100);
  if (!r || r.Seq === undefined || r.Ts === undefined || !r.Stats) return null;
  return { seq: r.Seq, ts: r.Ts, p1Goals: r.Stats["1"] ?? 0, p2Goals: r.Stats["2"] ?? 0 };
}

/** Goals of the FPL home/away team given which TxLINE participant is FPL's home team. */
export function homeAwayGoals(f: Finalised, homeParticipant: 1 | 2): { home: number; away: number } {
  return homeParticipant === 1 ? { home: f.p1Goals, away: f.p2Goals } : { home: f.p2Goals, away: f.p1Goals };
}
