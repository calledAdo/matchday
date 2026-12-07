-- Devnet only: keeper tops up a curator's SOL shortfall so they can pay matchup creation rent.
CREATE TABLE curator_gas_topups (
  id bigserial PRIMARY KEY,
  wallet text NOT NULL,
  lamports bigint NOT NULL,
  signature text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX curator_gas_topups_wallet ON curator_gas_topups(wallet, created_at);
