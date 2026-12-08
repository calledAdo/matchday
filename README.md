# Matchday

**Fantasy Premier League, head to head, with real prices.**

**What if Chelsea had signed the other five?** A Chelsea fan account could pick five current
Premier League players the club was linked with and five it actually signed. Which five will
score more Fantasy Premier League (FPL) points this weekend?

On Matchday, a **curator** turns a football opinion into a market. They choose the players on
each side, put their name to the matchup and fund its opening pool. Fans can see both lineups
and their opening prices on a shareable card, then back either side. Each player earns points
in their real fixture. The official gameweek totals decide the outcome.

**[Try Matchday on devnet](https://matchday-lime-two.vercel.app) · [Watch the 3:32 demo](https://youtu.be/nWFjZjgjzA0)**

**One curator market you can inspect today.** In GW15, Touchline Five put five popular picks
up against five differentials. Matchday priced Template Five at 10.95¢ to win and Differential
Five at 89.05¢ to win or tie. The curator seeded the market with 25 devnet tokens. In the
demo, a second wallet spends 5 tokens on **Differential Five or tie** and receives 5.36
shares. The receipt and the position under **Me → Bets** show the trade.
[Open the market](https://matchday-lime-two.vercel.app/m/gw15%3Acm%3Atouchline-five%3Atemplate-five-vs-differential-five-2) · [See the card fans can share](https://matchday-lime-two.vercel.app/share/market/gw15%3Acm%3Atouchline-five%3Atemplate-five-vs-differential-five-2/card.png)

The demo uses mUSDC, the devnet collateral. Matchday creates a browser play wallet for new users.
To use your own wallet, select **Connect Solflare** in the top-right corner. **Me → Wallet**
shows the active address and balance. **Become a curator** is available under **Me**.

We built Matchday for the Solana **Perps and Prediction Markets** hackathon in December 2026. The [Built with](#built-with) section credits the open-source components used in the project.

---

## Contents

1. [Who creates the market?](#who-creates-the-market)
2. [How Matchday works](#how-matchday-works)
3. [Why the pm-AMM](#why-the-pm-amm)
4. [Curators and who pays for liquidity](#curators-and-who-pays-for-liquidity)
5. [Fees: the 50 / 40 / 10 split](#fees-the-50--40--10-split)
6. [Settlement you can check](#settlement-you-can-check)
7. [How deeply we use the sponsor stack](#how-deeply-we-use-the-sponsor-stack)
8. [Why Solana](#why-solana)
9. [Running locally](#running-locally)
10. [What's next](#whats-next)

---

## Who creates the market?

Football influencers already have places where fans debate their picks. Matchday gives a
streamer a way to play out one of those debates over a weekend. Before kickoff, the streamer
asks the chat to pick three United midfielders to take on the streamer's three Arsenal
defenders. They publish the six names and the opening prices while everyone is watching.
When the stream resumes on Sunday, both sides can point to the same score.

Other curators bring different kinds of football knowledge. An FPL analyst can publish five
low-ownership picks against the five most managers favour, so readers can follow the analyst’s
weekly call player by player. A pundit might argue on a podcast that Arsenal’s back three
will outscore Liverpool’s front three. A football punter who expects a low-scoring weekend could build a different
market around the same Arsenal defenders, this time putting them up against three popular
captaincy picks. Followers can judge that call against the opening price.

Each market carries its curator’s name. Fans can follow the curator into the next gameweek,
and the curator can earn a share of fees when people trade. Seeding the pool puts their own
capital at risk and gives the first fan a price they can act on immediately.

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
  S -->|7 winners claim 1 collateral token per share<br/>LPs claim residuals| T
```

1. **A curator builds a matchup.** Pick a format (Duel 1v1, Trio, Five or a full XI with a real
   formation), name both teams, choose their colours, pick players with a search that works the
   way FPL managers type (`odegaard`, `bruno fer`, `mci haa`). Outside Duel, you can name a captain for double points. A curator can publish up to five matchups per gameweek, until 90 minutes before the first relevant kickoff.
2. **Matchday prices it.** Curators never set odds. We model each player's gameweek points from
   their history and FPL projections. We combine the two teams, doubling captains and cancelling shared picks at equal weight. Matchday estimates the probability of Team A winning outright, accounts for ties with a half-point correction, and caps the opening quote between 1¢ and 99¢.
3. **The curator publishes in one transaction** that creates the market and deposits their
   opening liquidity at that price (details in [Curators](#curators-and-who-pays-for-liquidity)).
4. **Everyone trades.** The ticket shows the fee, average execution price and estimated shares before the trader confirms. A winning share redeems for one unit of collateral.
5. **Prices move with trading.** The app follows live FPL points alongside the on-chain market price. A goal changes the score. Fans can trade on that news, and the indexer records the resulting executions for the chart.
6. **Settlement** follows official FPL points, after a public 2-hour review window, with fixture
   results checked against TxLINE's on-chain sports data.
7. **Winners claim.** Liquidity providers withdraw and claim their residuals. Curators and LPs
   claim their share of fees.

**The resolution rule is fixed and mechanical:** Team A wins if the sum of its players' official
gameweek `total_points` (captain doubled) is **strictly greater** than Team B's. A tie goes to
Team B. A player who doesn't play scores 0. No free-text questions, no human judgement.

---

## Why the pm-AMM

**Who quotes the first fan a price?** Touchline Five could bring an audience to a new
matchup, but its first buyer still needed someone to take the other side. The curator’s deposit
funded the pool, Matchday’s player projections set the opening quote, and the PREDICT pm-AMM
on Solana let the buyer trade against that liquidity immediately. Subsequent buys and sells
move the pool price. [PREDICT pm-AMM](https://predict-pm-amm.dev)

The pm-AMM models a binary outcome as the sign of a score at a deadline. If the current
score difference is `s` and the remaining change has standard deviation `σ√(T − t)`, the
model gives YES a price of `Φ(s / (σ√(T − t)))`. In Matchday the score is **Team A’s FPL
points minus Team B’s points**. Matchday uses player projections to set the opening price.
Once the market opens, the pool quotes against its reserves and traders can act on what
happens on the pitch. [Moallemi & Robinson, *The pm-AMM*](https://www.paradigm.xyz/2024/11/pm-amm)

### 1. Why model the difference between two teams?

We measured skew on real FPL data from gameweeks 1–13 of the 2026/27 season.

| Quantity | Skew | What we saw |
|---|---:|---|
| One player’s points | 1.63 | Many low scores, with an occasional big haul pulling the distribution to the right |
| Player A − player B (top pairs) | 0.02 | The differences in this sample were much more symmetric |
| Manager A − manager B | 0.06 | The same pattern held across whole teams |

Consider “Will Haaland score more than 10?” A rare hat-trick matters a great deal to that
question. In Template Five versus Differential Five, the outcome is a **difference of sums**.
Both teams have players who can return two points or produce a haul. Shared players at equal
weight cancel exactly. The measured symmetry is one reason to use a Gaussian approximation
for the point difference. Testing the tails or the accuracy of the opening odds would require
more than a skew statistic.

See the [pm-AMM matchup tests and results](research/pm-amm-fit/).

### 2. How the score changes over a gameweek

A gameweek’s points arrive in steps spread over several days and fixtures. A Friday goal can
put one side ahead while the other still has four players to play. By Monday night, the same
lead can be much harder to overturn. This is the intuition behind modelling the remaining
score change as a random walk over a shrinking time horizon.

The dynamic pm-AMM scales effective liquidity as `L = L₀·√(T − t)`. With a quarter of the
original time left, effective liquidity is half its initial level. The pool is deeper early
in the week. Later, a trade can move the price further as fewer fixtures remain undecided.

### 3. What happens to the curator’s liquidity?

As a binary market approaches resolution, better-informed traders can buy the winning token
from the pool and leave it holding more of the losing token. A passive constant-product pool
can lose much of its value this way. The dynamic pm-AMM reduces the liquidity exposed as
expiry approaches and releases outcome tokens to liquidity providers over time.

The paper studies this cost through **loss-versus-rebalancing**, the trading loss measured
against a portfolio rebalanced at fair prices. In its fee-free Gaussian model, the dynamic
schedule spreads expected losses over the market’s life. The paper’s worked result is an
expected loss of half the initial wealth by expiry under those assumptions.

That matters to Matchday because **the curator is the first LP**. A curator seeding 25 mUSDC
gets the first trader a quote on both sides. Their actual return depends on trading, the
winning outcome, residual tokens and fees. Matchday’s fee ledger also rewards the curator
for keeping that seed in the market. [Curator and LP fees](#fees-the-50--40--10-split)

### 4. Where the liquidity sits

The pm-AMM concentrates more liquidity around 50%, where YES and NO are similarly priced,
and less at the extremes. That suits a curator comparing two
competitive lineups. Near even odds, greater depth lets fans take opposing
positions with less price impact.

Matchday still opens a lopsided matchup at its estimated odds. In the recorded demo, the
popular Template Five opened around 11¢ and Differential Five around 89¢. Popularity made
the matchup interesting, while projected points determined its opening price.

### The alternatives, side by side

| Mechanism | Why it doesn't fit FPL matchups |
|---|---|
| **Order book** (CLOB) | Needs professional market makers on every market. Hundreds of curator matchups a week will never get quotes; most books would be empty. |
| **LMSR** | Fixed liquidity parameter, and the subsidiser's worst-case loss is built in. No natural way to thin liquidity as fixtures finish. |
| **CPMM** (x·y=k) | Its constant-product curve spreads liquidity across the price range and keeps quoting as expiry approaches. In a binary market the pool can end up holding mostly the losing token. |
| **Parimutuel pool** | No live price and no exit: you can't sell when your player is subbed off at half time. No price discovery during the gameweek. |
| **pm-AMM** | Uses a score-difference model and time-dependent liquidity. The curator’s deposit makes the first quote tradable. |

**Honest limit:** the pm-AMM is weakest on sudden jumps (a single red card, a hat-trick in one
match). Matchups dilute any single event across several players and fixtures, which is one more
reason we build team-vs-team rather than single-player markets.

---

## Curators and who pays for liquidity

The curator funds the opening pool with at least 25 mUSDC by default and pays the SOL creation
cost. Matchday estimates that cost before signing. The deposit gives the first trader liquidity
and makes the curator eligible for a share of fees.

There is a practical reason for asking the curator to seed it. The person proposing
“five cheap defenders versus Bruno and Palmer” may already have an audience for that debate.
They can give those fans a tradable market immediately. If few people trade, the curator
still bears the creation cost and liquidity risk. If the matchup draws sustained trading,
the curator shares in the fees that activity generates.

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
  Cu->>Cu: review the quoted costs and sign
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
- **Creation costs are quoted before signing.** The API uses a simulation and account rent to
  estimate the SOL reimbursement, then adds a 5,000-lamport buffer. The curator is the transaction
  fee payer. The keeper signs the transaction containing the quoted reimbursement and seed.
- **Both signers approve the same costs.** Before broadcasting, the API checks the returned
  transaction against the one the keeper signed and verifies the curator’s signature. Changing
  the seed or reimbursement changes the signed message.
- **The stock PREDICT program supports both roles.** The keeper signs `initialize_market` as
  authority, and the curator signs `deposit_liquidity` as the LP. Combining the instructions
  lets the curator fund the market and leaves resolution with the keeper.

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
  enough to take their liquidity below the original seed before expiry, their 50% joins the time-weighted LP allocation. This stops a curator from pulling liquidity out
  from under traders.
- **The house keeps 10%** for running the API, indexer and settlement. Matchday seeds only the
  markets it creates itself, on the same terms as any curator.

**Example.** A matchup trades 5,000 USDC. Traders pay 100 USDC in fees: 50 to PREDICT, 50 to the
creator fee. Of that 50: curator 25, LPs 20, house 5. If the curator is the only LP, they get 45.

The ledger runs in integer micro-USDC. Claims are signed by the wallet, rate-limited, reserved in
the database *before* the payout is sent, and safe to retry: a claim can't be paid twice, and a
payout whose blockhash expired without landing is released to be claimed again. The keeper signs
fee payouts. Operators can separately sweep funds to a configured treasury address.

---

## Settlement you can check

The PREDICT program has no oracle: the market authority resolves. That's a trust problem, so
Matchday makes resolution slow, public and checkable.

```mermaid
stateDiagram-v2
  [*] --> Trading: published
  Trading --> WaitingForData: last kickoff + 115 min (endTs)
  WaitingForData --> Proposed: FPL bonus points confirmed for every fixture day<br/>+ fixture checks pass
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
  TxLINE's on-chain program (a read-only simulation). A missing proof normally keeps the market pending. An operator can explicitly waive a mapped fixture with `--skip-txline`. The proposal records the waiver.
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

The pm-AMM handles market creation, swaps, liquidity and redemption. Matchday indexes the program’s transactions and pays fee claims from the keeper wallet.

| pm-AMM capability | Where Matchday uses it |
|---|---|
| `initialize_market` with `initial_price_bps` | Curated matchups open at Matchday’s calculated price, inside the co-signed publish transaction |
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
RPC. Positions, balances, claims and curator profiles follow the active wallet. The header displays
the connected Solflare address and opens the wallet menu.

### TxLINE

The settlement runner compares finalised fixture scores with FPL and validates TxLINE fixture records through a read-only Solana simulation. The proposal includes the checks and any explicit waivers. Official FPL data supplies individual player points.

---

## Why Solana

- **Small trades make sense.** A fan risking 2 USDC on their argument can't pay a dollar in gas.
- **Fast confirmation matters during matches.** A fan reacting to a goal can place a trade, check its receipt on Solana and see the shares in their wallet while the game is still under way.
- **Network profiles** configure the RPC, collateral mint and program ID. The public hackathon app uses devnet.

- **Sports data lives on-chain here.** TxLINE posts match data roots to Solana, which is what
  makes the settlement guardrail possible.
- **Wallets people already have.** Solflare, plus a burner play wallet for anyone who has none.

---

## Running locally

Use Node.js 22, pnpm 10.34.9 and a PostgreSQL database accessible to your local user.
With PostgreSQL running, create a dedicated local database. Run these commands from the repository root.

```sh
pnpm install --frozen-lockfile
createdb matchday_dev
export DATABASE_URL=postgresql://localhost/matchday_dev
export NETWORK=devnet
export WEB_ORIGIN=http://localhost:3130
pnpm -F api import:gw14
pnpm dev
```

The import applies migrations
and loads the bundled GW14 registry and curator profiles. Open [the local app](http://localhost:3130).
The web app proxies requests to Fastify on port 4000. The API starts the indexer.
Settlement runs separately through `apps/api/scripts/settle.ts` for a specified gameweek.

Publishing, funding and fee payouts require a funded devnet keeper. Settlement also uses TxLINE
credentials. See the [API settings](apps/api/.env.example) and [RPC and keeper settings](.env.example).
For checks, run `pnpm lint`, `pnpm typecheck` and `pnpm test`.

## What's next

- **Manager callouts and Google sign-in** are in development for V5. The released builder lets one curator pick both teams and seed the market.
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
