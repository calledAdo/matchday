export type GwState = "pre_deadline" | "locked" | "live" | "settling" | "settled";

export interface GwStateInput {
  deadline: string;
  firstKickoff: string | null;
  estimatedEnd: string | null;
  dataChecked: boolean;
  finished: boolean;
  now: Date;
}

/**
 * Pre-deadline -> Locked (deadline passed, no kickoff yet) -> Live (first kickoff .. last kickoff + 115 min)
 * -> Settling (matches over, FPL has not set data_checked) -> Settled (data_checked).
 */
export function deriveGwState(i: GwStateInput): GwState {
  const t = i.now.getTime();
  if (i.dataChecked) return "settled";
  if (t < Date.parse(i.deadline)) return "pre_deadline";
  const first = i.firstKickoff ? Date.parse(i.firstKickoff) : null;
  const end = i.estimatedEnd ? Date.parse(i.estimatedEnd) : null;
  if (first !== null && t < first) return "locked";
  if (end !== null && t < end) return "live";
  if (i.finished && end === null) return "settled";
  return end === null && first === null ? "locked" : "settling";
}

export const STATE_LABEL: Record<GwState, string> = {
  pre_deadline: "Pre-deadline",
  locked: "Locked",
  live: "Live",
  settling: "Settling",
  settled: "Settled",
};

/** 93_600_000 -> "1d 2h", 3_900_000 -> "1h 5m", 125_000 -> "2m 5s". */
export function formatCountdown(ms: number): string {
  if (ms <= 0) return "now";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${s % 60}s`;
}
