export const markCreated = "UPDATE submissions SET status='created',spec_id=id WHERE id=$1";

export const insertDraft = "INSERT INTO submissions(id,gw,curator_id,payload,status,closes_at) VALUES($1,$2,$3,$4,'awaiting_signature',$5)";

export const weekInventory = `SELECT spec_id AS id,matchup->>'curatorId' AS curator,'created' AS status FROM markets WHERE gw=$1 UNION SELECT id,curator_id,status FROM submissions WHERE gw=$1`;

export const expireDrafts = "UPDATE submissions SET status='rejected' FROM publish_drafts d WHERE submissions.id=d.spec_id AND submissions.gw=$1 AND status='awaiting_signature' AND d.expires_at<now()-interval '2 minutes'";

export const lockWeek = 'SELECT pg_advisory_xact_lock(31415,$1)';

export const listWithStats = `SELECT s.payload,s.id,s.status,
      (SELECT sum(usdc) FROM trades WHERE market_pda=m.market_pda) AS volume,
      (SELECT sum(fee_creator) FROM trades WHERE market_pda=m.market_pda) AS fee,
      (SELECT sum(amount) FROM fee_accruals WHERE market_pda=m.market_pda AND wallet=m.created_by AND role IN ('lp','curator')) AS share,
      EXISTS(SELECT 1 FROM lp_events WHERE market_pda=m.market_pda AND wallet=m.created_by AND kind='withdraw' AND extract(epoch FROM block_time)<m.end_ts) AS withdrew
      FROM submissions s LEFT JOIN markets m ON m.spec_id=s.spec_id WHERE ($1::int IS NULL OR s.gw=$1) AND ($2::text IS NULL OR s.curator_id=$2) ORDER BY s.created_at`;
