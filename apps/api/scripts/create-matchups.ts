import { config } from "../src/config";
import fs from 'node:fs';
import { parseArgs } from 'node:util';
import { Transaction } from '@solana/web3.js';
import { getElementSummary, getBootstrap, getFixtures } from '@matchday/fpl/index';
import { readRegistry } from '../src/db/queries/markets';
import { db } from '../src/db/pool';
import { priceMatchup } from '@matchday/core/curators/price';
import { isSubmission, specId, validate } from '@matchday/core/curators/validate';
import type { Submission } from '@matchday/core/curators/types';
import type { MatchupSubmission } from '@matchday/core/curators/types';
import { chainNow } from '@matchday/chain/clock';
import { connection } from '@matchday/chain/client';
import { MIN_SEND_DURATION_SECS, MIN_SOL_PER_MARKET } from '@matchday/chain/config';
import { keeperClient } from '../src/keeper/keeper';
import { solBalance, usdcBalance } from '@matchday/chain/balances';
import { buildPublication } from '../src/services/publication';
import { usdcToRaw } from '@matchday/chain/units';

async function main() {
  const {values} = parseArgs({options:{gw:{type:'string'},seed:{type:'string',default:'100'},file:{type:'string'},'dry-run':{type:'boolean'}}});
  const gw = Number(values.gw), seed = Number(values.seed);
  if (!Number.isInteger(gw) || gw < 1 || gw > 38 || !Number.isFinite(seed) || seed <= 0) throw new Error('Supply --gw 1..38 and a positive seed.');
  const dry = values['dry-run'];
  const file = values.file ?? new URL(`../seed/curated/gw${gw}.json`, import.meta.url);
  const seeds: unknown = values.file || fs.existsSync(file) ? JSON.parse(fs.readFileSync(file,'utf8')) : [];
  if (!Array.isArray(seeds) || !seeds.every(isSubmission) || seeds.some(row => row.gw !== gw)) throw new Error('Invalid seed file for this gameweek.');
  const [bootstrap, fixtures, records] = await Promise.all([getBootstrap(),getFixtures(gw),db.query<{id:string; status:Submission['status']; payload:MatchupSubmission}>('SELECT id,status,payload FROM submissions WHERE gw=$1',[gw])]);
  const stored = records.rows.map(({id,status,payload}) => ({...payload,id,status}));
  const pending = stored.filter(row => row.status === 'pending');
  const registry = await readRegistry(gw);
  const candidates = pending.map(row => ({id:row.id,row:row as MatchupSubmission,pending:true}));
  const taken = new Set([...stored.map(row => row.id),...registry.map(entry => entry.specId)]);
  const extra = new Map<string,number>();
  for (const row of seeds) {
    const sameTeam = (left: typeof row.a,right: typeof row.a) => left.name === right.name && left.captain === right.captain && [...left.players].sort().join() === [...right.players].sort().join();
    const same = (other: typeof row | NonNullable<typeof registry[number]['matchup']>) => row.curatorId === other.curatorId && sameTeam(row.a,other.a) && sameTeam(row.b,other.b);
    if (registry.some(entry => entry.matchup && same(entry.matchup)) || candidates.some(item => same(item.row))) continue;
    const id = specId(row,taken);
    taken.add(id);
    candidates.push({id,row,pending:false});
  }
  const ready = [];
  for (const item of candidates) {
    const {id,row} = item;
    if (registry.some(entry => entry.specId === id)) {
      if (item.pending && !dry) await db.query("UPDATE submissions SET status='created',spec_id=id WHERE id=$1",[id]);
      continue;
    }
    const added = extra.get(row.curatorId) ?? 0;
    const published = registry.filter(entry => entry.matchup?.curatorId === row.curatorId).map(entry => entry.specId);
    const queued = stored.filter(entry => entry.curatorId === row.curatorId && entry.status !== 'rejected').map(entry => entry.id);
    const count = new Set([...published,...queued]).size + added - Number(item.pending);
    const {errors,question,closesAt,endTs} = validate(row,bootstrap,fixtures,count);
    if (errors.length || !endTs || !closesAt) { console.log(`Skip ${id}: ${errors.join(' ')}`); continue; }
    const {initialPriceBps} = await priceMatchup(row,gw,{bootstrap,summary:getElementSummary});
    if (!item.pending) extra.set(row.curatorId,added+1);
    ready.push({...item,question,closesAt,endTs,initialPriceBps});
  }
  console.table(ready.map(({question,initialPriceBps,endTs}) => ({question,initialPriceBps,endTs})));
  if (dry) return console.log('--dry-run: nothing sent.');
  if (!ready.length) return;
  const conn = connection();
  if (await conn.getGenesisHash() !== 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG') throw new Error('Devnet required.');
  const {publicKey} = keeperClient();
  const house=(await db.query('SELECT id FROM curators WHERE owner=\'\' OR (house AND owner=$1)',[publicKey.toBase58()])).rows;
  const rawSeed=usdcToRaw(values.seed!);
  if(rawSeed<usdcToRaw(config.MIN_CURATOR_SEED)) throw new Error('Seed below minimum');
  if (await solBalance(conn,publicKey) < ready.length*MIN_SOL_PER_MARKET || await usdcBalance(conn,publicKey) < ready.length*seed) throw new Error('Insufficient keeper funds.');
  for (const item of ready) {
    if(!house.some(row=>row.id===item.row.curatorId)) continue;
    if((await db.query('SELECT 1 FROM markets WHERE spec_id=$1',[item.id])).rowCount) continue;
    const now = await chainNow(conn);
    const durationSecs = item.endTs-now;
    if (durationSecs < MIN_SEND_DURATION_SECS || now*1000 >= Date.parse(item.closesAt)) continue;
    const built=await buildPublication(publicKey.toBase58(),rawSeed,item.question,item.endTs,item.initialPriceBps);
    const signature=await conn.sendRawTransaction(Transaction.from(built.partial).serialize());
    console.log(item.id,signature);
    if((await conn.confirmTransaction({signature,blockhash:built.blockhash,lastValidBlockHeight:built.lastValidBlockHeight},'confirmed')).value.err) throw new Error('House publication failed');
    const result={...built,signature};
    const entry = {specId:item.id,marketId:result.marketId,marketPda:result.marketPda,question:item.question,kind:'curator_matchup' as const,circle:'global' as const,matchup:item.row,initialPriceBps:item.initialPriceBps,endTs:item.endTs,seedUsdc:seed,createdAt:new Date().toISOString(),txSig:result.signature};
    const client=await db.connect();
    try {
      await client.query('BEGIN');
      await client.query(`INSERT INTO markets(spec_id,gw,kind,market_pda,market_id,question,matchup,initial_price_bps,end_ts,created_at,created_by,registry) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,[item.id,gw,entry.kind,entry.marketPda,entry.marketId,item.question,item.row,item.initialPriceBps,item.endTs,entry.createdAt,publicKey.toBase58(),entry]);
      await client.query("INSERT INTO price_points VALUES($1,$2,$3,'open')",[entry.marketPda,entry.createdAt,item.initialPriceBps/10000]);
      if (item.pending) await client.query("UPDATE submissions SET status='created',spec_id=id WHERE id=$1",[item.id]);
      await client.query('COMMIT');
    } finally {await client.query('ROLLBACK');client.release();}
  }
  await db.end();
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
