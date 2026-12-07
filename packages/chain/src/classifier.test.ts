import { readdirSync,readFileSync } from 'node:fs';
import { describe,it,expect } from 'vitest';
import { classify,type RawTransaction } from './classifier';
const dir=new URL('../../../apps/api/test/fixtures/',import.meta.url);
const market='DL3PNd7g5cWgpUikFFKoSFSzabUiJN7uLemHyB5KNCu9';
describe('GW14 finalized instructions',()=>{
  for(const file of readdirSync(dir).filter(name => name.endsWith(".json"))) it(file.slice(3,10),()=>{
    const tx:RawTransaction=JSON.parse(readFileSync(new URL(file,dir),'utf8'));
    const events=classify(tx,market);
    expect(events).toHaveLength(1);
    if(file.startsWith('md-1uq')) expect(events[0]).toMatchObject({direction:'sell',side:'yes',usdc:2.40933,shares:5.013394,feeDao:0.024585});
    else if(file.startsWith('md-46W')) expect(events[0]).toMatchObject({direction:'buy',side:'yes',usdc:5,shares:10.026788,feeCreator:0.05});
    else expect(events[0]).toMatchObject({kind:'deposit',usdc:250});
    expect(classify(tx,'other')).toEqual([]);
  });
});

