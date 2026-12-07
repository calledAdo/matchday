-- Backup play-money faucet (devnet only): one keeper-funded mUSDC top-up per wallet.
CREATE TABLE play_money_drips (
  wallet text PRIMARY KEY,
  ip_hash text NOT NULL,
  amount_raw bigint NOT NULL,
  signature text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX play_money_drips_ip ON play_money_drips(ip_hash, created_at);
