export const lockCuratorGas = 'SELECT pg_advisory_xact_lock(316003)';

export const countCuratorGas = "SELECT count(*) AS count FROM curator_gas_topups WHERE wallet=$1 AND created_at>now()-interval '24 hours'";

export const reserveCuratorGas = 'INSERT INTO curator_gas_topups(wallet,lamports) VALUES($1,$2) RETURNING id';

export const recordCuratorGas = 'UPDATE curator_gas_topups SET signature=$2 WHERE id=$1';

export const releaseCuratorGas = 'DELETE FROM curator_gas_topups WHERE id=$1 AND signature IS NULL';
