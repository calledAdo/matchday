import { describe, expect, it } from 'vitest';
import { fold, searchPlayers } from './search';

const players = [
  ['Groß','Pascal','Groß','BHA','Brighton'],
  ['Ødegaard','Martin','Ødegaard','ARS','Arsenal'],
  ['Haaland','Erling','Haaland','MCI','Man City'],
  ['B.Fernandes','Bruno','Fernandes','MUN','Man Utd'],
  ['M.Salah','Mohamed','Salah','LIV','Liverpool'],
  ['Graham','','Graham','WHU','West Ham'],
  ['Wan-Bissaka','Aaron','Wan-Bissaka','AVL','Aston Villa'],
].map(([web_name,first_name,second_name,team_short,team_name],index)=>({web_name,first_name,second_name,team_short,team_name,selected_by:index,price:10-index,form:index,ep:index||null}));

describe('player search',()=>{
  it.each([['gross','Groß'],['Groß','Groß'],['odegaard','Ødegaard'],['erling','Haaland'],['bruno fer','B.Fernandes'],['mci haa','Haaland'],['salah','M.Salah'],['ham','Graham'],['bissaka','Wan-Bissaka']])('%s finds %s',(query,expected)=>{
    expect(searchPlayers(players,query).map(player=>player.web_name)).toEqual([expected]);
  });
  it('folds punctuation and special letters',()=>expect(fold("É.Ø'ß-ÆŒŁĐı")).toBe('eoss aeoeldi'));
  it('requires every token',()=>expect(searchPlayers(players,'erling ars')).toEqual([]));
  it('respects the selected sort for an empty query',()=>{
    expect(searchPlayers(players,'','price')[0]).toBe(players[0]);
    expect(searchPlayers(players,'','ep').at(-1)).toBe(players[0]);
  });
  it('ranks display names before personal names before club words',()=>{
    const pool=['City','Cityson','Other','Another','Last'].map((web_name,index)=>({...players[2],web_name,first_name:index===2?'City':'',selected_by:index}));
    expect(searchPlayers(pool,'city').map(player=>player.web_name)).toEqual(['City','Cityson','Other','Last','Another']);
  });
});
