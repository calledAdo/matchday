import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { gwOfSpec, marketLabels, parseSubjects } from '@matchday/core/app/market-meta';
import type { RegistryEntry } from '@matchday/core/markets/registry-types';
import { resolved } from '@matchday/core/ui/colors';
import type { Curator } from '@matchday/core/curators/types';
import { playerLabels, type CardPlayer } from './player-labels';
import { sharePaths } from './paths';

async function load<T>(path: string): Promise<T | null> {
  const api = process.env.API_URL ?? 'http://127.0.0.1:4000';
  const response = await fetch(`${api}/${path}`, {
    next: { revalidate: 60 }, signal: AbortSignal.timeout(5000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Share details are unavailable.');
  return response.json();
}

export async function cardData(id: string) {
  if (!id || id.length > 256 || /[/\\]/.test(id) || id === '.' || id === '..') return null;
  const market = await load<RegistryEntry>('markets/' + encodeURIComponent(id));
  if (!market) return null;
  const gw = gwOfSpec(market.specId);
  const labels = marketLabels(market.kind, market.question, gw ?? 0, market.matchup);
  const title = (market.matchup?.title || market.question).replace(/^GW\d+:\s*/i, '');
  const colors = resolved(market.matchup?.a.color ?? '#2F6BFF', market.matchup?.b.color ?? '#D92B2B', market.matchup?.b.away);
  const sidedTie = market.kind === 'captain_clash' || market.kind === 'league_matchup';
  const sides = [
    { name: labels.yes, price: market.initialPriceBps / 100, color: colors.a.hex },
    { name: labels.no + (sidedTie ? ' or tie' : ''), price: (10000 - market.initialPriceBps) / 100, color: colors.b.hex },
  ];
  const label = [gw && `GW ${gw}`, market.matchup?.format.toUpperCase() ?? labels.tag].filter(Boolean).join('  /  ');
  return { market, gw, title, label, sides, description: `Opening prices · ${sides.map(s => s.name + ' ' + s.price.toString() + '¢').join(' · ')}` } as const;
}

export type MarketCard = NonNullable<Awaited<ReturnType<typeof cardData>>>;

export async function lineupData({ market, gw }: MarketCard) {
  const meta = market.matchup;
  const clash = market.kind === 'captain_clash';
  if (!gw || (!meta && !clash)) return null;
  const clashIds = parseSubjects(market.specId).players;
  const teams = meta ? [meta.a, meta.b] : clashIds.map(id => ({ players: [id], name: '', captain: undefined }));
  if (teams.length !== 2 || teams.some(team => !team.players.length)) return null;
  const [roster, curator] = await Promise.all([
    load<{ players: CardPlayer[] }>('players?gw=' + gw).catch(() => null),
    meta ? load<Curator>('curators/' + encodeURIComponent(meta.curatorId)).catch(() => null) : null,
  ]);
  const byId = new Map(roster?.players.map(p => [p.id, p]));
  const selected = teams.flatMap(team => team.players.map(id => byId.get(id)));
  if (selected.some(p => !p)) return null;
  const faceoff = teams.every(team => team.players.length === 1);
  const labels = playerLabels(selected.filter(p => p !== undefined), faceoff);
  const colors = resolved(meta?.a.color ?? selected[0]!.team_colors[0],
    meta?.b.color ?? selected.at(-1)!.team_colors[0], meta?.b.away);
  const sides = teams.map((team, index) => {
    const players = team.players.map(id => ({
      ...byId.get(id)!, label: labels.get(id)!, captain: id === team.captain,
    }));
    return { players, name: faceoff ? players[0].label : team.name, color: index ? colors.b : colors.a };
  });
  return { sides, faceoff, xi: meta?.format === 'xi', curator: curator?.name || meta?.curatorId || 'Matchday' };
}

export type Lineup = NonNullable<Awaited<ReturnType<typeof lineupData>>>;

export async function shareMetadata(id: string): Promise<Metadata> {
  // Keep the existing client page usable during an API outage.
  const card = await cardData(id).catch(() => null);
  if (!card) return {};
  const request = await headers();
  const host = request.get('host');
  if (!host) return {};
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  const origin = `${local ? 'http' : 'https'}://${host}`;
  const paths = sharePaths(id);
  const title = `${card.title} · Matchday`;
  const description = card.description;
  const image = { url: new URL(paths.image, origin).href, width: 1200, height: 630, alt: card.title + ' — ' + description };
  return {
    title, description,
    openGraph: { title, description, siteName: 'Matchday', type: 'website', url: new URL(paths.page, origin).href, images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  };
}
