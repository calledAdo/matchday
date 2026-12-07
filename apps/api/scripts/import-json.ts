import { config } from "../src/config";
import { readFile } from 'node:fs/promises';
import { db, migrate } from '../src/db/pool';
import type { RegistryEntry } from '@matchday/core/markets/registry-types';
import type { Profile } from '../src/services/curators/profiles';

async function data<T>(name: string): Promise<T> {
  return JSON.parse(await readFile(new URL(`../seed/${name}.json`, import.meta.url), 'utf8'));
}
if ((config.NETWORK) !== 'devnet') throw new Error('GW14 fixtures require devnet');
await migrate();
const client = await db.connect();
try {
  await client.query('BEGIN');
  for (const file of ['curators']) {
    for (const profile of await data<(Profile & {house?:boolean})[]>(file)) {
      await client.query('INSERT INTO curators(id,name,initials,avatar,bio,owner,featured,house) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(id) DO NOTHING',
        [profile.id,profile.name,profile.initials,profile.avatar,profile.bio,profile.owner,profile.featured,profile.house ?? false]);
    }
  }
  const samples: Record<string,[number,number][]> = {};
  for (const entry of await data<RegistryEntry[]>('registry/gw14')) {
    await client.query(`INSERT INTO markets(spec_id,gw,kind,market_pda,market_id,question,matchup,initial_price_bps,end_ts,created_at,registry)
      VALUES($1,14,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT(spec_id) DO NOTHING`,
      [entry.specId,entry.kind,entry.marketPda,entry.marketId,entry.question,entry.matchup,entry.initialPriceBps,entry.endTsOnChain ?? entry.endTs,entry.createdAt,entry]);
    await client.query("INSERT INTO price_points VALUES($1,$2,$3,'open') ON CONFLICT DO NOTHING",[entry.marketPda,entry.createdAt,entry.initialPriceBps/10000]);
    for (const [ts,price] of samples[entry.specId] ?? []) {
      await client.query("INSERT INTO price_points VALUES($1,$2,$3,'sample') ON CONFLICT DO NOTHING",[entry.marketPda,new Date(ts),price]);
    }
  }
  await client.query('COMMIT');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally { client.release(); await db.end(); }
