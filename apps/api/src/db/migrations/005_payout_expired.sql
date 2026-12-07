-- A claim whose blockhash expired without landing can never land; mark it expired so the amount is claimable again.
ALTER TABLE payouts DROP CONSTRAINT IF EXISTS payouts_status_check;
ALTER TABLE payouts ADD CONSTRAINT payouts_status_check CHECK (status IN ('prepared','confirmed','failed','expired'));
