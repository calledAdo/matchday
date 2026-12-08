export interface CardPlayer {
  id: number;
  web_name: string;
  first_name: string;
  second_name: string;
  team_short: string;
  team_colors: [string, string];
  position: string;
}

// Compare the labels printed on this card. A shared pick has one identity on both sides.
export function playerLabels(players: CardPlayer[], duel: boolean) {
  const unique = new Map(players.map(player => [player.id, player]));
  const labels = new Map(Array.from(unique, ([id, player]) => [id, player.web_name]));
  const fullName = (p: CardPlayer) => [p.first_name, p.second_name || p.web_name].filter(Boolean).join(' ');
  const formats = [
    ...(duel ? [] : [(p: CardPlayer) => p.first_name ? p.first_name[0] + '. ' + p.web_name : p.web_name]),
    fullName,
    (p: CardPlayer) => fullName(p) + ' · ' + p.team_short,
    (p: CardPlayer) => fullName(p) + ' #' + p.id,
  ];
  for (const format of formats) {
    const seen = new Set<string>();
    const duplicates = new Set<string>();
    const key = (label: string) => label.normalize('NFKC').trim().toLowerCase();
    for (const label of labels.values()) {
      if (seen.has(key(label))) duplicates.add(key(label));
      seen.add(key(label));
    }
    if (!duplicates.size) break;
    for (const [id, label] of labels) {
      if (duplicates.has(key(label))) labels.set(id, format(unique.get(id)!));
    }
  }
  return labels;
}
