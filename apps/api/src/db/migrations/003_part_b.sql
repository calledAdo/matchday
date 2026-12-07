CREATE TABLE publish_drafts (
  id uuid PRIMARY KEY, spec_id text UNIQUE NOT NULL REFERENCES submissions(id), owner text NOT NULL,
  partial_tx bytea NOT NULL, last_height bigint NOT NULL, registry jsonb NOT NULL,
  expires_at timestamptz NOT NULL, signature text UNIQUE
);
CREATE TABLE fee_accruals (
  market_pda text REFERENCES markets(market_pda), wallet text NOT NULL,
  role text CHECK(role IN ('curator','lp','house')), amount numeric(30,0) NOT NULL CHECK(amount>=0),
  computed_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(market_pda,wallet,role)
);
CREATE TABLE payouts (
  id uuid PRIMARY KEY, wallet text NOT NULL, amount numeric(30,0) NOT NULL CHECK(amount>=1000000),
  signature text UNIQUE NOT NULL, wire bytea NOT NULL, last_height bigint NOT NULL,
  status text NOT NULL CHECK(status IN ('prepared','confirmed','failed')), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX payouts_inflight ON payouts(wallet) WHERE status='prepared';
