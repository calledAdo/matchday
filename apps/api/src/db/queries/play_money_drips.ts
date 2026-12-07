export const lockPlayMoney = 'SELECT pg_advisory_xact_lock(316002)';

export const checkPlayMoney = "SELECT EXISTS(SELECT 1 FROM play_money_drips WHERE wallet=$1) AS used,(SELECT count(*) FROM play_money_drips WHERE ip_hash=$2 AND created_at>now()-interval '24 hours') AS count";

export const reservePlayMoney = 'INSERT INTO play_money_drips(wallet,ip_hash,amount_raw) VALUES($1,$2,$3)';

export const recordPlayMoney = 'UPDATE play_money_drips SET signature=$2 WHERE wallet=$1';

export const releasePlayMoney = 'DELETE FROM play_money_drips WHERE wallet=$1 AND signature IS NULL';
