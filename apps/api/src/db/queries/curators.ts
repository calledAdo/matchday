export const insert = 'INSERT INTO curators(id,name,initials,avatar,bio,owner) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING *';

export const byId = 'SELECT * FROM curators WHERE id=$1';

export const listWithStats = `SELECT c.*,COALESCE((SELECT jsonb_object_agg(gw,stats) FROM (SELECT gw,jsonb_build_object('matchups',count(*),'volume',sum((registry->>'volume')::numeric)) AS stats FROM markets WHERE matchup->>'curatorId'=c.id GROUP BY gw) counts),'{}') AS "byGw" FROM curators c ORDER BY created_at,id`;

export const idExists = 'SELECT id FROM curators WHERE id=$1';

export const byOwner = 'SELECT id FROM curators WHERE owner=$1';
