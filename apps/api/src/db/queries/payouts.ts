export const finish = "UPDATE payouts SET status=$2 WHERE id=$1 AND status='prepared'";

export const prepare = "INSERT INTO payouts(id,wallet,amount,signature,wire,last_height,status) VALUES($1,$2,$3,$4,$5,$6,'prepared') RETURNING *";

export const pending = "SELECT id FROM payouts WHERE wallet=$1 AND status='prepared'";

export const byWalletAndId = 'SELECT * FROM payouts WHERE wallet=$1 AND id=$2';

export const lockWallet = 'SELECT pg_advisory_xact_lock(hashtextextended($1,42))';

export const claimable = `SELECT (coalesce((SELECT sum(amount) FROM fee_accruals WHERE wallet=$1),0)-coalesce((SELECT sum(amount) FROM payouts WHERE wallet=$1 AND status IN ('prepared','confirmed')),0))::text AS owed`;
