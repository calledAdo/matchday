export const tradeSelect = `SELECT signature AS sig,market_pda AS "marketPda",spec_id AS "specId",side,direction AS action,usdc::float8,shares::float8,(extract(epoch FROM block_time)*1000)::float8 AS ts FROM trades JOIN markets USING(market_pda)`;

export const insertTrade = `INSERT INTO trades VALUES($1,$2,$3,to_timestamp($4),$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT DO NOTHING`;

export const creatorFees = 'SELECT coalesce(sum(fee_creator),0)::text AS total FROM trades WHERE market_pda=$1';
