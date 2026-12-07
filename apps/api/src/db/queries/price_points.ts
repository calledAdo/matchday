export const marketHistory = 'SELECT ts,price FROM price_points JOIN markets USING(market_pda) WHERE spec_id=$1 ORDER BY ts';

export const sample = "INSERT INTO price_points VALUES($1,now(),$2,'sample') ON CONFLICT DO NOTHING";

export const insertTradePrice = `INSERT INTO price_points SELECT $1,GREATEST(to_timestamp($2),COALESCE(max(ts)+interval '1 microsecond',to_timestamp($2))),$3,'trade' FROM price_points WHERE market_pda=$1 AND ts>=to_timestamp($2) AND ts<to_timestamp($2)+interval '1 second'`;

export const openPrice = "INSERT INTO price_points VALUES($1,$2,$3,'open')";
