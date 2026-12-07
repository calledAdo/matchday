export const lastSignature = 'SELECT last_signature FROM indexer_cursors WHERE market_pda=$1';

export const advance = 'INSERT INTO indexer_cursors VALUES($1,$2) ON CONFLICT(market_pda) DO UPDATE SET last_signature=excluded.last_signature';
