"""Replay FPL team matchups against three prediction-market curves."""

import argparse
import json
import math
import random
from datetime import datetime
from pathlib import Path
from statistics import NormalDist, mean, pstdev, quantiles


NORMAL = NormalDist()
GAMEWEEKS = range(6, 15)
LEADS = (1.5, 24, 72, 120)
MATCH_HOURS = 115 / 60
POSITION_MEAN = {1: 3.5, 2: 3.5, 3: 3.8, 4: 4.0}
POSITION_SD = {1: 2.5, 2: 3.0, 3: 3.3, 4: 3.6}


def forecast(history, week, position):
    past = {gw: rows for gw, rows in history.items() if gw < week}
    played = [sum(row['total_points'] for row in rows) for rows in past.values()
              if sum(row['minutes'] for row in rows) > 0]
    count = len(played)
    # Blend the player's record with five observations at the position average.
    average = (count * (mean(played) if count else 0) + 5 * POSITION_MEAN[position]) / (count + 5)
    weight = count if count > 1 else 0
    deviation = pstdev(played) * math.sqrt(count / (count - 1)) if weight else 0
    deviation = max(1.5, (weight * deviation + 5 * POSITION_SD[position]) / (weight + 5))
    recent = [sum(row['minutes'] for row in rows) for gw, rows in past.items() if gw >= week - 4]
    chance = (sum(minutes > 0 for minutes in recent) + .5) / (len(recent) + 1)
    # Mix the played distribution with zero points for a missed gameweek.
    return chance * average, math.sqrt(chance * (deviation**2 + average**2) - (chance * average)**2)


def load_weeks(folder):
    with (folder / 'boot.json').open() as source:
        positions = {p['id']: p['element_type'] for p in json.load(source)['elements']}
    with (folder / 'hist.json').open() as source:
        histories = json.load(source)
    weeks = {week: {} for week in GAMEWEEKS}
    for player, rows in histories.items():
        player = int(player)
        history = {}
        for row in rows:
            history.setdefault(row['round'], []).append(row)
        for week in GAMEWEEKS:
            if week in history:
                fixtures = history[week]
                kickoff = datetime.fromisoformat(fixtures[0]['kickoff_time'].replace('Z', '+00:00'))
                weeks[week][player] = (
                    sum(row['selected'] for row in fixtures),
                    sum(row['total_points'] for row in fixtures), kickoff.timestamp() / 3600,
                    *forecast(history, week, positions[player]),
                )
    for week, players in weeks.items():
        ranked = sorted(players, key=lambda player: -players[player][0])
        weeks[week] = {player: players[player][1:] for player in ranked[:120]}
    return weeks


def matchup(players, size):
    # Keep team A before team B for every subsequent random draw.
    picks = random.sample(list(players), 2 * size)
    return [(player, 1 if index < size else -1, *players[player])
            for index, player in enumerate(picks)]


def clip(price):
    return min(1 - .002, max(.002, price))


def fair_price(gap, variance):
    # A tie settles NO. Apply a half-point continuity correction.
    return clip(NORMAL.cdf((gap - .5) / math.sqrt(variance)) if variance > 1e-6 else float(gap > .5))


def jump_path(team, gap, variance):
    events = sorted((kickoff + random.random() * MATCH_HOURS, player, sign, points, average, sd)
                    for player, sign, points, kickoff, average, sd in team)
    for hour, _, sign, points, average, sd in events:
        gap += sign * (points - average)
        variance -= sd**2
        yield hour, fair_price(gap, variance)


def smooth_path(team):
    kickoffs = {row[3] for row in team}
    times = sorted({kickoff + MATCH_HOURS * step / 20 for kickoff in kickoffs for step in range(1, 21)})
    offsets = dict.fromkeys((row[0] for row in team), 0.)
    previous = offsets.copy()
    for hour in times:
        gap = variance = 0
        for player, sign, points, kickoff, average, sd in team:
            elapsed = min(1, max(0, (hour - kickoff) / MATCH_HOURS))
            last = previous[player]
            if elapsed > last:
                # A Brownian bridge ends at the observed points by full time.
                fraction = (elapsed - last) / (1 - last)
                noise = (sd * math.sqrt((elapsed - last) * (1 - elapsed) / (1 - last))
                         * random.gauss(0, 1) if elapsed < 1 else 0)
                offsets[player] += fraction * (points - average - offsets[player]) + noise
                previous[player] = elapsed
            gap += sign * (average + offsets[player])
            variance += sd * sd * (1 - elapsed)
        yield hour, fair_price(gap, variance)


def market_path(team, mode):
    gap = sum(sign * average for _, sign, _, _, average, _ in team)
    variance = sum(row[5]**2 for row in team)
    wins = sum(row[1] * row[2] for row in team) > 0
    kickoffs = [row[3] for row in team]
    events = jump_path(team, gap, variance) if mode == 'jump' else smooth_path(team)
    return fair_price(gap, variance), list(events), wins, min(kickoffs), max(kickoffs) + MATCH_HOURS


def pm(price):
    score = NORMAL.inv_cdf(price)
    no = score * NORMAL.cdf(score) + NORMAL.pdf(score)
    return no - score, no


def lmsr(price):
    return -math.log(price), -math.log(1 - price)


def cpmm(price):
    return math.sqrt((1 - price) / price), math.sqrt(price / (1 - price))


def lp_return(curve, path, lead, fee=False):
    price, events, wins, kickoff, end = path
    opened = kickoff - lead
    yes, no = curve(price)
    liquidity = 1 / max(yes, no)
    held_yes, held_no = 1 - liquidity * yes, 1 - liquidity * no
    remaining, fees = 1., 0
    for hour, fair in events:
        yes, no = curve(price)
        if curve is pm:
            # Withdraw both reserves in proportion to the drop in sqrt(time left).
            new = math.sqrt(max(end - hour, 0) / (end - opened))
            held_yes += liquidity * (remaining - new) * yes
            held_no += liquidity * (remaining - new) * no
            remaining = new
        target = fair
        if fee:
            target = max(fair * .98, min(price, 1 - (1 - fair) * .98))
        target = clip(target)
        if target != price:
            if fee:
                next_yes, next_no = curve(target)
                cost = liquidity * remaining * (next_no - no if target > price else next_yes - yes)
                fees += cost * .02 / .98 / 2
            price = target
    yes, no = curve(price)
    return (held_yes + liquidity * remaining * yes if wins else held_no + liquidity * remaining * no), fees


def report_shape(weeks):
    print('1) SHAPE of (points A - points B) and how many pieces of news')
    for size in (1, 3, 5, 11):
        gaps, largest, kickoffs = [], [], []
        for players in weeks.values():
            for _ in range(600):
                team = matchup(players, size)
                surprises = [sign * (points - average) for _, sign, points, _, average, _ in team]
                gaps.append(sum(surprises) / math.sqrt(sum(row[5]**2 for row in team)))
                largest.append(max(map(abs, surprises)) / (sum(map(abs, surprises)) or 1))
                kickoffs.append(len({row[3] for row in team}))
        center, spread = mean(gaps), pstdev(gaps)
        standardized = [(gap - center) / spread for gap in gaps]
        skew = mean(value**3 for value in standardized)
        excess = mean(value**4 for value in standardized) - 3
        print(f'{size}v{size}: skew {skew:+.2f} excess kurtosis {excess:+.2f}  '
              f'biggest player = {mean(largest):.0%} of the surprise, distinct kickoff times {mean(kickoffs):.1f}')


def tenth_percentile(values):
    return quantiles(values, n=10)[0]


def returns_row(weeks, size, lead):
    returns = {name: [] for name in ('pm jump', 'pm smooth', 'pm fee', 'lmsr', 'cpmm')}
    fees, left, half = [], [], []
    for players in weeks.values():
        for _ in range(350):
            team = matchup(players, size)
            jump = market_path(team, 'jump')
            for name, curve in [('pm jump', pm), ('lmsr', lmsr), ('cpmm', cpmm)]:
                returns[name].append(lp_return(curve, jump, lead)[0])
            wealth, fee = lp_return(pm, jump, lead, fee=True)
            returns['pm fee'].append(wealth)
            fees.append(fee)
            duration = jump[4] - jump[3]
            left.append(math.sqrt(duration / (duration + lead)))
            half.append(math.sqrt(duration / 2 / (duration + lead)))
            returns['pm smooth'].append(lp_return(pm, market_path(team, 'smooth'), lead)[0])
    amounts = ' '.join(f'{name} {mean(values):.2f} ({tenth_percentile(values):.2f})'
                       for name, values in returns.items())
    print(f'{size}v{size} opened {lead:>5}h before 1st kickoff | {amounts} | liquidity left at kickoff '
          f'{mean(left):.0%}, halfway {mean(half):.0%}, creator fee from arbs {mean(fees):.3f}')


def opening_depth(curve, seed):
    return seed / curve(.5)[0] * (curve(.55)[1] - curve(.5)[1])


def report_random_walk():
    print('\n4) CHECK: ideal random walk with news arriving evenly over the market, opened at 50c (paper says LPs keep 0.50)')
    wealth = []
    for _ in range(3000):
        distance, events = 0, []
        for step in range(1, 301):
            distance += random.gauss(0, 1 / math.sqrt(300))
            time = step / 300
            remaining = 1 - time
            price = NORMAL.cdf(distance / math.sqrt(remaining)) if remaining > 1e-9 else float(distance > 0)
            events.append((time, clip(price)))
        wealth.append(lp_return(pm, (.5, events, distance > 0, 0, 1), 0)[0])
    print('LP keeps', round(mean(wealth), 3))


def near_even_row(weeks, size, lead):
    returns = {name: [] for name in ('pm', 'fee', 'lmsr', 'cpmm')}
    fractions, dead_time = [], []
    while len(fractions) < 2500:
        players = weeks[random.choice(GAMEWEEKS)]
        path = market_path(matchup(players, size), 'jump')
        if not .45 <= path[0] <= .55:
            continue
        for name, curve in [('pm', pm), ('fee', pm), ('lmsr', lmsr), ('cpmm', cpmm)]:
            returns[name].append(lp_return(curve, path, lead, fee=name == 'fee')[0])
        duration = path[4] - path[3]
        fractions.append([math.sqrt(duration * part / (duration + lead)) for part in (1, .5, .1)])
        dead_time.append(lead / (duration + lead))
    loss = 1 - mean(returns['pm'])
    liquidity = [mean(column) for column in zip(*fractions)]
    # Scale fixed LMSR depth by the pm-AMM's mean loss per unit seeded.
    ratios = [part * opening_depth(pm, 1) / (loss * opening_depth(lmsr, 1)) for part in liquidity]
    print(f"{size}v{size} {lead:>5}h | back: pm {mean(returns['pm']):.2f} "
          f"(worst10% {tenth_percentile(returns['pm']):.2f}) pm+fee {mean(returns['fee']):.2f} "
          f"lmsr {mean(returns['lmsr']):.2f} cpmm {mean(returns['cpmm']):.2f} | dead time {mean(dead_time):.0%} "
          f"| liquidity at kickoff {liquidity[0]:.0%} half {liquidity[1]:.0%} last10% {liquidity[2]:.0%} "
          f"| depth vs equal-loss LMSR: {ratios[0]:.1f}x {ratios[1]:.1f}x {ratios[2]:.1f}x "
          f"| volume for a sole curator (0.9%) to break even on 25: {25 * loss / .009:.0f}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('data_folder', type=Path, help='folder created by fetch.py')
    random.seed(11)
    weeks = load_weeks(parser.parse_args().data_folder)
    report_shape(weeks)
    print('\n2) LP money back per 1.00 seeded (mean, worst-10%), informed arbitrage, real GW6-14 results')
    for size in (1, 5, 11):
        for lead in LEADS:
            returns_row(weeks, size, lead)
    print('\n3) USDC needed to move 50c->55c per 25 seeded, at open')
    for name, curve in [('pm', pm), ('lmsr', lmsr), ('cpmm', cpmm)]:
        print(name, round(opening_depth(curve, 25), 2))
    report_random_walk()
    print('\n5) NEAR-EVEN markets only (opens 45-55c): money back, and depth against a fixed LMSR sized to lose the same amount')
    for size in (1, 5, 11):
        for lead in LEADS:
            near_even_row(weeks, size, lead)


if __name__ == '__main__':
    main()
