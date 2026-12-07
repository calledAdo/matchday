interface WeekFixture {
  id: number;
  home?: string;
  away?: string;
  kickoff: string | null;
  homeScore: number | null;
  awayScore: number | null;
  status: string;
}

export async function weekFixtures(gw: number): Promise<WeekFixture[]> {
  const response = await fetch(`/api/fpl/fixtures/${gw}`, {cache: 'no-store'});
  if (!response.ok) throw new Error('Fixtures unavailable');
  return response.json();
}
