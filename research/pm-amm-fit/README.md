# Does the pm-AMM fit FPL matchups?

This test pairs randomly drawn teams and asks whether the gap between their scores looks like a bell curve. It then replays each matchup to measure how much money a liquidity provider (LP) gets back and how much it costs to move the market price. The market reduces its liquidity as time runs out, following [Paradigm’s pm-AMM paper](https://www.paradigm.xyz/2024/11/pm-amm).

## Run it

From the repository root, use Python 3.11+ and the standard library. The public Fantasy Premier League (FPL) download takes about a minute. These commands keep the data outside the repo.

```sh
python3 research/pm-amm-fit/fetch.py ../fpl-data
python3 research/pm-amm-fit/amm_fit.py ../fpl-data
```

## Read the results

The analysis prints the same sections as the submission run in [results.txt](results.txt).

- **Shape and surprise (section 1).** From 3v3 up, the points gap after accounting for the expected score looks close to a bell curve. Skew measures asymmetry and excess kurtosis measures how heavily extreme gaps count. Both are zero for a bell curve. The 3v3 row gives skew −0.00 and excess kurtosis +0.28. In the 1v1 row, the biggest player accounts for 70% of the surprise on average. That share uses each player’s absolute difference from their expected points, so surprises on opposite sides cannot cancel.
- **Liquidity and depth (sections 2, 3 and 5).** Section 2 reports LP money back. Section 3 measures depth by the USDC needed to move the price from 50c to 55c. For an even matchup, look at the `5v5 72h` row in section 5, which selects opening prices of 45–55c. Against a fixed LMSR sized to lose the same amount, the pm-AMM has 2.3x the depth at kickoff, 1.6x halfway from kickoff to settlement and 0.7x with the last tenth left.
- **Ideal random walk (section 4).** With news arriving evenly, the LP keeps 0.506 per unit seeded, close to the paper’s 0.50.

## Limits

Fully informed arbitrageurs trade instantly, making the LP losses pessimistic. The simulation includes no ordinary traders or fees from them. Gameweek points and kickoff times are real. The minute each player’s points land is simulated. Opening prices come from a history-only version of our model. Production uses a different version.

The teams are drawn from popular players across nine gameweeks of one season. FPL revises its records, and the set of players who pass the 270-minute filter changes as the season progresses. A later download can therefore give slightly different numbers with the same random seed.
