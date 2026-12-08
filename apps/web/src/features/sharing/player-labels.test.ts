import { expect, it } from 'vitest';
import { playerLabels, type CardPlayer } from './player-labels';

function kamara(id: number, first_name: string, team_short = 'AVL'): CardPlayer {
  return { id, web_name: 'Kamara', first_name, second_name: 'Kamara', team_short,
    position: 'MID', team_colors: ['#fff', '#000'] };
}

it('keeps a shared pick familiar and disambiguates different players across the card', () => {
  const a = kamara(1, 'Boubacar');
  const b = kamara(2, 'Abu', 'HUL');
  expect([...playerLabels([a, a], false).values()]).toEqual(['Kamara']);
  expect([...playerLabels([a, b, a], false).values()]).toEqual(['B. Kamara', 'A. Kamara']);
  expect([...playerLabels([a, b], true).values()]).toEqual(['Boubacar Kamara', 'Abu Kamara']);
});

it('expands matching initials and qualifies identical full names with their clubs', () => {
  const players = [kamara(1, 'Abu'), kamara(2, 'Adam'), kamara(3, 'Abu', 'HUL')];
  expect([...playerLabels(players, false).values()]).toEqual(['Abu Kamara · AVL', 'Adam Kamara', 'Abu Kamara · HUL']);
});
