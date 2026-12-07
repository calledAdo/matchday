import type { RegistryEntry } from '@matchday/core/markets/registry-types';
import { db } from '../pool';

export async function readRegistry(gw: number): Promise<RegistryEntry[]> {
  const result = await db.query<{ registry: RegistryEntry }>('SELECT registry FROM markets WHERE gw=$1 ORDER BY created_at,spec_id', [gw]);
  return result.rows.map(row => row.registry);
}

export async function appendEntry(gw: number, entry: RegistryEntry) {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    await client.query(`INSERT INTO markets(spec_id,gw,kind,market_pda,market_id,question,matchup,initial_price_bps,end_ts,created_at,registry)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`, [entry.specId,gw,entry.kind,entry.marketPda,entry.marketId,entry.question,entry.matchup,entry.initialPriceBps,entry.endTsOnChain ?? entry.endTs,entry.createdAt,entry]);
    await client.query("INSERT INTO price_points VALUES($1,$2,$3,'open')", [entry.marketPda,entry.createdAt,entry.initialPriceBps/10000]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

export async function patchEntry(gw: number, specId: string, patch: Partial<RegistryEntry>) {
  const result = await db.query<{registry: RegistryEntry}>(`UPDATE markets SET registry=registry || $3::jsonb,
    resolved_side=coalesce($4,resolved_side), resolved_at=coalesce($5,resolved_at)
    WHERE gw=$1 AND spec_id=$2 RETURNING registry`, [gw,specId,patch,patch.resolved?.side,patch.resolved?.at]);
  if (!result.rows.length) throw new Error(`Unknown market ${specId}`);
  return result.rows[0].registry;
}

export const registryBySpec = 'SELECT registry FROM markets WHERE spec_id=$1';

export const listRegistries = `SELECT registry || jsonb_build_object('volume',coalesce((SELECT sum(usdc) FROM trades WHERE trades.market_pda=markets.market_pda),0)) AS registry FROM markets WHERE ($1::int IS NULL OR gw=$1) ORDER BY created_at`;

export const listWeeks = 'SELECT DISTINCT gw FROM markets ORDER BY gw';

export const pendingAccruals = 'SELECT market_pda FROM markets WHERE resolved_side IS NOT NULL AND NOT EXISTS(SELECT 1 FROM fee_accruals WHERE fee_accruals.market_pda=markets.market_pda)';

export const markResolved = 'UPDATE markets SET resolved_side=$2,resolved_at=now() WHERE market_pda=$1';

export const indexable = 'SELECT market_pda,last_signature,end_ts FROM markets LEFT JOIN indexer_cursors USING(market_pda) WHERE resolved_side IS NULL ORDER BY spec_id';

export const oldestMarket = 'SELECT market_pda FROM markets ORDER BY created_at LIMIT 1';

export const recordPublication = `INSERT INTO markets(spec_id,gw,kind,market_pda,market_id,question,matchup,initial_price_bps,end_ts,created_at,created_by,registry) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT(spec_id) DO NOTHING`;

export const lockForLedger = 'SELECT * FROM markets WHERE market_pda=$1 FOR UPDATE';
