export const insertAccrual = 'INSERT INTO fee_accruals(market_pda,wallet,role,amount) VALUES($1,$2,$3,$4)';

export const deleteForMarket = 'DELETE FROM fee_accruals WHERE market_pda=$1';

export const walletAccruals = `SELECT market_pda,role,amount::text,
  sum(amount) OVER (ORDER BY computed_at, market_pda, role ROWS UNBOUNDED PRECEDING) <=
    (SELECT coalesce(sum(amount),0) FROM payouts WHERE wallet=$1 AND status='confirmed') AS paid
  FROM fee_accruals WHERE wallet=$1 ORDER BY market_pda,role`;
