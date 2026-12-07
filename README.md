# Matchday

**Fantasy Premier League, head to head, with real prices.**

Curators build two teams of real FPL players and put them against each other: *"Template XI vs
Differential XI"*, *"Haaland (C) vs Evanilson + Silva"*, *"£22.5m of defenders vs £19m of
creators"*. Everyone else trades which side scores more FPL points this gameweek. Prices move as
team news drops, kickoffs pass and goals go in. Markets settle from official FPL data, on Solana,
on the [PREDICT pm-AMM](https://predict-pm-amm.dev).

**Try it live: [matchday-lime-two.vercel.app](https://matchday-lime-two.vercel.app)** (Solana devnet, free play money: no wallet needed to start).

> Built for the Solana **Perps & Prediction Markets** hackathon (Dec 2026). Everything in this
> repository was built during the hackathon. Open-source components we rely on are listed at the end.

---

## Contents

1. [The problem](#the-problem)
2. [How Matchday works](#how-matchday-works)
3. [Why the pm-AMM](#why-the-pm-amm-and-not-an-order-book-lmsr-cpmm-or-a-pool)
4. [Curators and who pays for liquidity](#curators-and-who-pays-for-liquidity)
5. [Fees: the 50 / 40 / 10 split](#fees-the-50--40--10-split)
6. [Settlement you can check](#settlement-you-can-check)
7. [How deeply we use the sponsor stack](#how-deeply-we-use-the-sponsor-stack)
8. [Why Solana](#why-solana)
9. [What's next](#whats-next)

---

## The problem

FPL has **11 million+ managers**, and every one of them argues every week: *is the template
right, is the differential worth it, is Haaland worth the captaincy at 76% ownership?* Those
arguments live in group chats and on podcasts, and they never get settled with anything at stake.

Existing prediction markets don't serve this:

- **They list the wrong questions.** Big platforms list match results. FPL managers care about
  *player points*, *captains* and *their picks against the crowd's*.
- **Long-tail questions have no liquidity.** A market on "these 5 cheap defenders vs Bruno +
  Palmer" will never attract an order-book market maker.
- **Nobody curates.** Open market creation fills up with junk; closed creation can't keep up with
  the thousands of debates FPL produces each week.

Matchday's wedge: **team-vs-team FPL matchups, built by curators, priced fairly at open by the
protocol, and traded on an AMM designed for exactly this shape of outcome.**

---

## How Matchday works

```mermaid
flowchart LR
  C([Curator]) -->|1 builds two teams<br/>names, colours, captain| B[Team builder]
  B -->|2 fair opening price<br/>from player point distributions| Q[Quote]
  Q -->|3 one co-signed transaction:<br/>create market + curator liquidity| S[(Solana<br/>PREDICT pm-AMM)]
  T([Traders]) -->|4 buy / sell<br/>Team A or Team B| S
  S -->|5 trades, prices, LP events| I[Matchday indexer]
  I --> UI[Charts, history,<br/>positions, earnings]
  F[(Official FPL data<br/>+ TxLINE proofs)] -->|6 after the gameweek| K[Keeper: propose,<br/>wait 2 h, re-check, resolve]
  K --> S
  S -->|7 winners claim 1 USDC per share<br/>LPs claim residuals| T
```

1. **A curator builds a matchup.** Pick a format (Duel 1v1, Trio, Five or a full XI with a real
   formation), name both teams, choose their colours, pick players with a search that works the
   way FPL managers type (`odegaard`, `bruno fer`, `mci haa`), and set a captain (×2).
2. **Matchday prices it.** Curators never set odds. We model each player's gameweek points from
   their history, combine both teams (captain ×2, shared players cancel out), and compute the
   probability that Team A outscores Team B. That probability is the market's opening price.
3. **The curator publishes in one transaction** that creates the market and deposits their
   opening liquidity at that price (details in [Curators](#curators-and-who-pays-for-liquidity)).
4. **Everyone trades.** One tap with the built-in play wallet, or with Solflare. A share of the
   winning side pays 1 USDC.
5. **Prices move with the gameweek.** Team news, kickoffs, goals and bonus points all move the
   price. Every trade becomes a point on the market's price chart.
6. **Settlement** follows official FPL points, after a public 2-hour review window, with fixture
   results checked against TxLINE's on-chain sports data.
7. **Winners claim.** Liquidity providers withdraw and claim their residuals. Curators and LPs
   claim their share of fees.

**The resolution rule is fixed and mechanical:** Team A wins if the sum of its players' official
gameweek `total_points` (captain doubled) is **strictly greater** than Team B's. A tie goes to
Team B. A player who doesn't play scores 0. No free-text questions, no human judgement.

---

## Why the pm-AMM (and not an order book, LMSR, CPMM or a pool)

The pm-AMM ([Moallemi & Robinson, Paradigm 2024](https://www.paradigm.xyz/2024/11/pm-amm))
assumes a specific kind of outcome: the result is the **sign of a "score" that moves like a
Gaussian random walk until a deadline**, and the YES price is
`Φ(score / σ√(T − t))`. FPL matchups fit that assumption unusually well.

### 1. The score really is Gaussian

The thing that decides a matchup is **Team A's points minus Team B's points**. We measured the
shape of that quantity on real FPL data (season 2026/27, gameweeks 1–13):

| Quantity | Skew | Fit for the pm-AMM |
|---|---|---|
| One player's points | 1.63 | Poor: lopsided (lots of 2s, rare 15s) |
| **Player A − player B** (top pairs) | **0.02** | Near-perfect bell curve |
| **Manager A − manager B** | **0.06** | Near-perfect bell curve |

A matchup is a *difference of sums*. Summing several players pulls the distribution towards a
normal curve (central limit theorem), and taking the difference cancels the skew. That's why
Matchday is built on **matchups** rather than "will Haaland score 10+?": it puts every market in
the exact regime the pm-AMM was designed for.

### 2. The score moves like a random walk over the gameweek

A gameweek's points arrive in steps spread over three or four days and ten fixtures: one match
on Friday night, the bulk on Saturday, more on Sunday and Monday, bonus points after each match
day. To the market, the score difference drifts in many small, independent increments: a random
walk, not one big jump. The pm-AMM's **time-decaying liquidity** (`L = L₀·√(T − t)`) matches
that: as fixtures finish, less uncertainty is left, and the pool deliberately thins out so prices
can move to where the remaining fixtures point.

### 3. Liquidity providers aren't wiped out

On a constant-product AMM, an LP in a binary market ends with roughly nothing: as the outcome
becomes certain, the pool is drained by traders who know more. The dynamic pm-AMM spreads that
loss evenly over the market's life (**uniform loss-versus-rebalancing**) and pays LPs a steady
drip of outcome tokens, so an LP expects to finish with about half their capital rather than
zero. That matters to us: **our curators are the LPs.** A curator who seeds 25 USDC knows the
risk is bounded and predictable, which is what makes curator-funded markets possible at all.

### 4. Liquidity sits where the action is

The pm-AMM concentrates liquidity around 50% and thins out at the extremes. Matchday prices
every matchup fairly at open, and curators are encouraged to build balanced matchups, so
markets open where the pool is deepest and trading is most two-sided.

### The alternatives, side by side

| Mechanism | Why it doesn't fit FPL matchups |
|---|---|
| **Order book** (CLOB) | Needs professional market makers on every market. Hundreds of curator matchups a week will never get quotes; most books would be empty. |
| **LMSR** | Fixed liquidity parameter, and the subsidiser's worst-case loss is built in. No natural way to thin liquidity as fixtures finish. |
| **CPMM** (x·y=k) | Spreads liquidity over all prices, including 1% and 99% where nobody trades, and LPs lose almost everything at resolution. |
| **Parimutuel pool** | No live price and no exit: you can't sell when your player is subbed off at half time. No price discovery during the gameweek. |
| **pm-AMM** | Always quotes a price, sized for Gaussian scores, liquidity decays with time to deadline, bounded and predictable LP loss. |

**Honest limit:** the pm-AMM is weakest on sudden jumps (a single red card, a hat-trick in one
match). Matchups dilute any single event across several players and fixtures, which is one more
reason we build team-vs-team rather than single-player markets.

---

## Curators and who pays for liquidity

Every pm-AMM market needs starting liquidity. Matchday's answer: **the person who creates the
market pays for it, and is paid back from the fees it earns.** Manifold uses the same model
(creators subsidise their own markets), and it keeps market creation honest: a curator who
publishes matchups nobody wants to trade pays for that, and a curator with an audience earns.

### One transaction, two signers, three jobs

```mermaid
sequenceDiagram
  autonumber
  actor Cu as Curator wallet
  participant API as Matchday API
  participant K as Keeper (server only)
  participant SOL as Solana / pm-AMM

  Cu->>API: POST /matchups (signed message: teams, seed)
  API->>API: validate teams, compute fair price,<br/>quote creation cost from live rent
  API->>K: build one transaction
  Note over K: ① curator → keeper: SOL for account rent<br/>② initialize_market (authority = keeper, fair price)<br/>③ deposit_liquidity (signer = curator, seed)
  K-->>API: transaction partially signed by keeper
  API-->>Cu: transaction to review
  Cu->>Cu: wallet shows the exact transfer + deposit, user signs
  Cu->>API: signed transaction
  API->>API: byte-for-byte check: identical to what we built,<br/>only the curator's signature added
  API->>SOL: send
  SOL-->>API: confirmed: market live at the fair price
```

Why it's built this way:

- **It's atomic.** Either the market is created *with* the curator's liquidity, or nothing
  happens. There is never an empty market.
- **The curator can never settle their own market.** The pm-AMM lets the market's `authority`
  resolve it, so the authority is always the Matchday keeper. A curator who could settle would be
  able to bet on an outcome and then declare it.
- **The curator can't be over-charged.** Their wallet shows exactly what they sign: the rent
  transfer and their deposit. The keeper's signature only covers that exact transaction.
- **We don't pay for anyone's market.** The rent for the new accounts is read from the network at
  request time and paid by the curator in the same transaction. On devnet, creating a market
  cost the keeper +0.000005 SOL net (the fee buffer).
- **No program changes were needed.** `deposit_liquidity` is open to any signer, and
  `initialize_market` only needs the authority's signature, so this works on the stock PREDICT
  program, the same one deployed on devnet and mainnet.

**Anyone can deepen a market** too: the market page has an *Add liquidity* panel with an
estimated pool share (the SDK's `simulateLpDeposit`) and plain risk wording. LPs can withdraw
and claim residuals from *Me → Bets*.

**Curating today is open to anyone with a wallet.** Profiles belong to a wallet: creating one
and publishing both require a signed message, and the server takes the curator's identity from
the signature, never from the request body. A single setting (`CURATORS_OPEN=false`) switches to
an allowlist without code changes.

---

## Fees: the 50 / 40 / 10 split

Every trade pays **2%** on the USDC leg. The PREDICT program splits it on-chain:

```mermaid
flowchart TD
  T[2% fee on every trade] --> P[1% PREDICT protocol<br/>on-chain, not ours]
  T --> A[1% market authority<br/>= Matchday keeper]
  A --> L{Matchday fee ledger}
  L -->|50%| CU[Curator who built the matchup]
  L -->|40%| LP[Liquidity providers<br/>by amount × time]
  L -->|10%| H[Matchday house]
```

**Why this split:**

- **The pm-AMM pays no fees into the pool.** Without a fee share, liquidity providers would have
  no reason to add money: they'd carry the risk and get nothing. So 40% goes to LPs.
- **LP shares are weighted by amount × time**, not by a snapshot. 100 USDC added at the start
  earns far more than 100 USDC added an hour before kickoff, so nobody can farm fees by arriving
  late.
- **Curators get 50% for building the market,** plus their LP share, because their opening seed
  is liquidity too. A curator who is the only LP keeps **90%** of the creator fee.
- **The curator must keep their opening liquidity in until the market ends.** If they withdraw
  early, their 50% goes to the remaining LPs. This stops a curator from pulling liquidity out
  from under traders.
- **The house keeps 10%** for running the API, indexer and settlement. Matchday seeds only the
  markets it creates itself, on the same terms as any curator.

**Example.** A matchup trades 5,000 USDC. Traders pay 100 USDC in fees: 50 to PREDICT, 50 to the
creator fee. Of that 50: curator 25, LPs 20, house 5. If the curator is the only LP, they get 45.

The ledger runs in integer micro-USDC. Claims are signed by the wallet, rate-limited, reserved in
the database *before* the payout is sent, and safe to retry: a claim can't be paid twice, and a
payout whose blockhash expired without landing is released to be claimed again. On mainnet, fees
are swept from the keeper to a team multisig (`TREASURY`) and payouts made from there.

---

## Settlement you can check

The PREDICT program has no oracle: the market authority resolves. That's a trust problem, so
Matchday makes resolution slow, public and checkable.

```mermaid
stateDiagram-v2
  [*] --> Trading: published
  Trading --> WaitingForData: last kickoff + 115 min (endTs)
  WaitingForData --> Proposed: FPL bonus points confirmed for every fixture day<br/>+ TxLINE proves every fixture finished
  Proposed --> Resolved: 2-hour window passes, data re-checked, same answer
  Proposed --> Proposed: re-check gives a different answer,<br/>new proposal, window restarts
  Proposed --> UnderReview: operator puts the market on hold
  Resolved --> [*]: winners claim, LPs claim residuals
```

- **Data readiness.** Markets settle only after FPL marks bonus points as added for every match
  day involved (or the whole gameweek's data as checked).
- **TxLINE guardrail.** For every fixture in the matchup, the settlement job checks TxLINE
  (TxODDS's sports data, with Merkle roots posted on Solana): the match must be marked
  *finalised*, its goals must equal FPL's score, and the fixture record must validate against
  TxLINE's on-chain program (a read-only simulation). If any fixture can't be proven finished,
  the market doesn't settle.
- **Propose, wait, re-check.** The keeper publishes a proposed outcome with its evidence (each
  side's total and every player's points) on the market page, waits a 2-hour window, re-fetches
  the data, and resolves only if the answer is unchanged. If FPL corrected a score in the
  meantime, a new proposal replaces the old one and the window restarts. An operator can put any
  market under manual review, and then it's never resolved automatically. (A public "report this
  result" button is on the roadmap.)
- **Honest limit:** TxLINE's free tier proves the *fixture*, not individual player stats, so FPL
  points still come from FPL's official API. Fully on-chain point verification would need
  TxLINE's paid stat proofs.

---

## How deeply we use the sponsor stack

### PREDICT pm-AMM (core, not a side feature)

Every market in Matchday is a pm-AMM market, and every money movement goes through it:

| pm-AMM capability | Where Matchday uses it |
|---|---|
| `initialize_market` with `initial_price_bps` | Every matchup opens at the protocol's fair price, inside the co-signed publish transaction |
| `deposit_liquidity` | Curator opening seed (atomic with creation) and *Add liquidity* for anyone |
| `withdraw_liquidity`, `claim_lp_residuals` | LP positions in *Me → Bets* |
| `swap` (USDC ↔ YES/NO, both directions) | The trade ticket, with `quoteSwap` for slippage limits |
| Creator fee routing (`creator_usdc`) | Feeds the 50/40/10 fee ledger |
| `resolve_market` (authority only) | Keeper settlement after the 2-hour review window |
| `claim_winnings` | One-tap claim on winning positions |
| `@pm-amm/sdk/math` (`simulateLpDeposit`) | Pool-share estimate before adding liquidity |
| Anchor IDL | The indexer decodes instructions to build trades, prices and LP history |
| Burner-wallet pattern from the builder kit | The default play wallet: judges and new users trade in one tap |

It also fills gaps the PREDICT team has asked builders for: **a sports app**, **an indexer**
(per-market trades, prices and LP events in Postgres) and **LP tooling** (positions, pool share,
residual claims, fee earnings).

### Solflare

Solflare is an optional second wallet next to the play wallet (`@solana/wallet-adapter-solflare`,
requested on devnet). **Solflare only signs; Matchday sends** every transaction through its own
RPC, so a trade always lands on the network Matchday is configured for, whatever network the
wallet shows. Because a dapp can't read the wallet's selected network, the app shows a one-time
"switch to devnet" card and a clear hint if a signature is cancelled after a mainnet preview
warning. Positions, balances, P&L, claims and curator profiles all follow whichever wallet is
active.

### TxLINE

Used as the settlement guardrail described above: no matchup resolves until TxLINE proves every
fixture involved is finished and its score matches FPL.

---

## Why Solana

- **Small trades make sense.** A fan risking 2 USDC on their argument can't pay a dollar in gas.
- **Fast confirmation** keeps trading live during matches: a goal at 15:37 is in the price
  seconds later.
- **One program on devnet and mainnet.** The pm-AMM uses the same program ID on both, so
  Matchday switches networks with a setting, not a rewrite.
- **Sports data lives on-chain here.** TxLINE posts match data roots to Solana, which is what
  makes the settlement guardrail possible.
- **Wallets people already have.** Solflare, plus a burner play wallet for anyone who has none.

---

## What's next

- **Season-long curator leaderboards:** volume, accuracy of fair prices, fees earned.
- **Multi-outcome matchups** ("which of these four teams scores most?") on pm-AMM groups.
- **Crowd-funded liquidity** through pm-AMM commitment vaults, once vaults distribute LP shares.
- **On-chain point verification** with TxLINE stat proofs.
- **Program-level improvements we'd ask PREDICT for:** a creator field separate from the
  resolver (so the creator fee reaches curators on-chain) and optional LP locks until a deadline.
- Before mainnet: legal review of real-money prediction markets per country, location
  restrictions and identity checks where required.

## Built with

[PREDICT pm-AMM](https://predict-pm-amm.dev) and `@pm-amm/sdk` · Solana web3.js and Anchor ·
`@solana/wallet-adapter-solflare` · TxLINE (TxODDS) · Next.js · Fastify · PostgreSQL ·
Tailwind CSS. The play wallet adapts the PREDICT builder kit's burner wallet (provenance noted in
the source). FPL data comes from the public Fantasy Premier League API. Matchday isn't affiliated
with the Premier League or FPL; it uses no club crests, kits or player images.
