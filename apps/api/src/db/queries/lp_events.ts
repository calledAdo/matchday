export const walletMarkets = `SELECT DISTINCT market_pda,question,coalesce(created_by,(SELECT owner FROM curators WHERE id=markets.matchup->>'curatorId')) AS created_by FROM lp_events JOIN markets USING(market_pda) WHERE wallet=$1 ORDER BY question`;

export const insertEvent = 'INSERT INTO lp_events VALUES($1,$2,$3,$4,$5,$6,to_timestamp($7)) ON CONFLICT DO NOTHING';

export const ledgerEvents = 'SELECT wallet,kind,usdc::text, floor(extract(epoch from block_time))::bigint AS ts FROM lp_events WHERE market_pda=$1 ORDER BY block_time,signature';
