CREATE TABLE curators (
  id text PRIMARY KEY, name text NOT NULL, initials text NOT NULL, avatar text NOT NULL,
  bio text NOT NULL, owner text NOT NULL, featured boolean NOT NULL DEFAULT false,
  house boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX curator_name ON curators(lower(name));
CREATE UNIQUE INDEX curator_owner ON curators(owner) WHERE owner <> '';
CREATE TABLE follows (
  wallet text NOT NULL, curator_id text REFERENCES curators NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(wallet, curator_id)
);
CREATE TABLE markets (
  spec_id text PRIMARY KEY, gw smallint NOT NULL CHECK(gw BETWEEN 1 AND 38), kind text NOT NULL,
  market_pda text UNIQUE NOT NULL, market_id numeric(20) NOT NULL, question text NOT NULL,
  matchup jsonb, initial_price_bps integer NOT NULL CHECK(initial_price_bps BETWEEN 0 AND 10000),
  end_ts bigint NOT NULL, created_at timestamptz NOT NULL, created_by text,
  resolved_side text CHECK(resolved_side IN ('yes','no')), resolved_at timestamptz, registry jsonb NOT NULL
);
CREATE TABLE submissions (
  id text PRIMARY KEY, gw smallint NOT NULL, curator_id text REFERENCES curators NOT NULL,
  payload jsonb NOT NULL, status text NOT NULL, closes_at timestamptz NOT NULL,
  spec_id text REFERENCES markets, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE trades (
  signature text NOT NULL, market_pda text REFERENCES markets(market_pda) NOT NULL, slot bigint NOT NULL,
  block_time timestamptz NOT NULL, wallet text NOT NULL, side text NOT NULL CHECK(side IN ('yes','no')),
  direction text NOT NULL CHECK(direction IN ('buy','sell')), usdc numeric NOT NULL, shares numeric NOT NULL,
  avg_price numeric NOT NULL, fee_creator numeric NOT NULL, fee_dao numeric NOT NULL, PRIMARY KEY(signature,market_pda)
);
CREATE INDEX trades_wallet_time ON trades(wallet,block_time DESC);
CREATE TABLE price_points (
  market_pda text REFERENCES markets(market_pda) NOT NULL, ts timestamptz NOT NULL, price double precision NOT NULL,
  source text NOT NULL CHECK(source IN ('open','trade','sample')), PRIMARY KEY(market_pda,ts)
);
CREATE TABLE lp_events (
  signature text PRIMARY KEY, market_pda text REFERENCES markets(market_pda) NOT NULL, wallet text NOT NULL,
  kind text NOT NULL CHECK(kind IN ('deposit','withdraw')), usdc numeric NOT NULL, shares numeric NOT NULL, block_time timestamptz NOT NULL
);
CREATE TABLE gas_drips (wallet text PRIMARY KEY, ip_hash text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE indexer_cursors (market_pda text PRIMARY KEY REFERENCES markets(market_pda), last_signature text NOT NULL);
