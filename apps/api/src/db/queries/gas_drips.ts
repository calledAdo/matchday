export const reserve = 'INSERT INTO gas_drips(wallet,ip_hash) VALUES($1,$2)';

export const checkDrips = "SELECT EXISTS(SELECT 1 FROM gas_drips WHERE wallet=$1) AS used,(SELECT count(*) FROM gas_drips WHERE ip_hash=$2 AND created_at>now()-interval '24 hours') AS count";

export const lockDrips = 'SELECT pg_advisory_xact_lock(316001)';
