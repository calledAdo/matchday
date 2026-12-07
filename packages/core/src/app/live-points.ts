export interface LiveRow {
  total_points: number;
  minutes: number;
}

/** Manager's live net points: sum(multiplier x live points) - transfer cost. Ignores auto-subs (uses deadline XI). */
export function managerLivePoints(
  picks: { element: number; multiplier: number }[],
  live: ReadonlyMap<number, LiveRow>,
  transferCost: number,
): number {
  let total = 0;
  for (const p of picks) total += p.multiplier * (live.get(p.element)?.total_points ?? 0);
  return total - transferCost;
}
