export type ShareKind = 'market' | 'curator';

export function sharePaths(kind: ShareKind, id: string) {
  const segment = encodeURIComponent(id);
  return {
    page: `/${kind === 'market' ? 'm' : 'c'}/${segment}`,
    image: `/share/${kind}/${segment}/card.png`,
  };
}
