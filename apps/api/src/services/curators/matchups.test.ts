import { describe,expect,it } from 'vitest';
import seeds from '../../../seed/curated/gw14.json';
import type { Bootstrap } from '@matchday/core/fpl/types';
import { marketLabels } from '@matchday/core/app/market-meta';
import { computeOutcome,dataNeeds,resolutionFromEntry } from '@matchday/core/settle/outcome';
import snapshot from '@matchday/core/curators/fixtures/gw14.json';
import { priceMatchup } from '@matchday/core/curators/price';
import { isSubmission,specId,validate } from '@matchday/core/curators/validate';
import { requestGw } from '@matchday/core/curators/request-gw';

const inputs: unknown[] = seeds;
const rows = inputs.filter(isSubmission);
const bootstrap = {elements:snapshot.elements,events:[{id:14,is_next:true}]} as Bootstrap;
const histories: Record<string,number[][]> = snapshot.histories;
const summary = async (id: number) => ({history:histories[id].map(([round,minutes,total_points]) => ({round,minutes,total_points}))});
const check = (row = rows[1],count = 0, now = 0) => validate(row,bootstrap,snapshot.fixtures,count,now);

describe('GW14 matchups',() => {
  it('validates all pinned teams and reproduces their opening prices',async () => {
    expect(rows).toHaveLength(4);
    for (const [index,row] of rows.entries()) {
      expect(check(row).errors).toEqual([]);
      expect((await priceMatchup(row,14,{bootstrap,summary})).initialPriceBps).toBe([2446,4066,9522,3974][index]);
    }
  });
  it('enforces publish limits at the boundary',() => {
    const close = Date.parse(check().closesAt!);
    expect(check(rows[1],4,close-1).errors).toEqual([]);
    expect(check(rows[1],5,close).errors).toHaveLength(2);
  });
  it('rejects invalid names, colours, squads, positions and missing fixtures',() => {
    const row = rows[1];
    for (const name of ['', 'a'.repeat(25),row.b.name]) expect(check({...row,a:{...row.a,name}}).errors.length).toBeGreaterThan(0);
    for (const players of [[],[411,411],[99999],[1,4,8]]) expect(check({...row,a:{...row.a,players}}).errors.length).toBeGreaterThan(0);
    expect(check({...row,a:{...row.a,color:'invalid' as never,captain:42}}).errors).toHaveLength(2);
    expect(check({...row,a:{...row.b,name:'Other',players:[...row.b.players].reverse()}}).errors).toContain('The two squads are identical.');
    expect(check({...rows[0],a:{...rows[0].a,players:rows[0].a.players.map(id => id===1 ? 566 : id)}}).errors).toContain('Choose an XI in a valid FPL formation.');
    expect(validate(row,bootstrap,[],0).errors).toContain('Haaland has no scheduled fixture.');
  });
  it('handles overlapping players, doubling, DNP, ties and missing data through a registry entry',() => {
    const matchup = {...rows[1],a:{...rows[1].a,players:[411,1,4]},b:{...rows[1].b,players:[1,79]}};
    const question = check(matchup).question;
    const resolution = resolutionFromEntry({specId:specId(matchup,new Set()),kind:'curator_matchup',question,matchup},14);
    expect(dataNeeds(resolution).players).toEqual([411,1,4,79]);
    const data = {playerPoints:{411:4,1:7,4:0,79:8},eventFields:{highest_score:null,average_entry_score:null},entries:{}};
    expect(computeOutcome(resolution,data)).toMatchObject({side:'no',evidence:{team_a_total:15,team_b_total:15,a_player_4:0}});
    data.playerPoints[79]--;
    expect(computeOutcome(resolution,data).side).toBe('yes');
    expect(() => computeOutcome(resolution,{...data,playerPoints:{}})).toThrow(/missing data/);
    expect(marketLabels('curator_matchup',question,14,matchup)).toMatchObject({yes:matchup.a.name,no:`${matchup.b.name} or tie`,tag:'CURATED'});
  });
  it('bounds questions and collision suffixes and rejects malformed input',() => {
    const row = {...rows[1],a:{...rows[1].a,name:'é'.repeat(24)},b:{...rows[1].b,name:'x'.repeat(24)}};
    expect(Buffer.byteLength(check(row).question)).toBeLessThanOrEqual(64);
    const first = specId(row,new Set());
    expect(specId(row,new Set([first]))).toMatch(/-2$/);
    expect(isSubmission({...row,a:null})).toBe(false);
    expect(requestGw(new Request('http://localhost/?gw=14'))).toBe(14);
    expect(requestGw(new Request('http://localhost/?gw=-1'))).toBeNull();
  });
});
