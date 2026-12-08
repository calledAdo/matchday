import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { gwOfSpec, marketLabels } from '@matchday/core/app/market-meta';
import type { Curator } from '@matchday/core/curators/types';
import type { RegistryEntry } from '@matchday/core/markets/registry-types';
import { resolved } from '@matchday/core/ui/colors';
import { sharePaths, type ShareKind } from './paths';

async function load<T>(resource: string, id: string): Promise<T | null> {
  if (!id || id.length > 256 || /[/\\]/.test(id) || id === '.' || id === '..') return null;
  const api = process.env.API_URL ?? 'http://127.0.0.1:4000';
  const response = await fetch(`${api}/${resource}/${encodeURIComponent(id)}`, {
    next: { revalidate: 60 }, signal: AbortSignal.timeout(5000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Share details are unavailable.');
  return response.json();
}

export async function cardData(kind: ShareKind, id: string) {
  if (kind === 'curator') {
    const curator = await load<Curator>('curators', id);
    if (!curator) return null;
    return { kind, title: curator.name, description: curator.bio || `Explore matchups curated by ${curator.name}.`,
      avatar: curator.avatar, initials: curator.initials } as const;
  }
  const market = await load<RegistryEntry>('markets', id);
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
  return { kind, title, label, sides, description: `Opening prices · ${sides.map(s => s.name + ' ' + s.price.toFixed(1) + '¢').join(' · ')}` } as const;
}

export async function shareMetadata(kind: ShareKind, id: string): Promise<Metadata> {
  // Keep the existing client page usable during an API outage.
  const card = await cardData(kind, id).catch(() => null);
  if (!card) return {};
  const request = await headers();
  const host = request.get('host');
  if (!host) return {};
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  const origin = `${local ? 'http' : 'https'}://${host}`;
  const paths = sharePaths(kind, id);
  const title = `${card.title} · Matchday`;
  const description = card.description;
  const image = { url: new URL(paths.image, origin).href, width: 1200, height: 630, alt: card.title + ' — ' + description };
  return {
    title, description,
    openGraph: { title, description, siteName: 'Matchday', type: 'website', url: new URL(paths.page, origin).href, images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  };
}
