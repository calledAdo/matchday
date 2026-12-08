export function sharePaths(id: string) {
  const segment = encodeURIComponent(id);
  return {
    page: `/m/${segment}`,
    image: `/share/market/${segment}/card.png`,
  };
}
