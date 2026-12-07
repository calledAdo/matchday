"""Download the public FPL inputs used by amm_fit.py."""

import argparse
import json
import time
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPException
from pathlib import Path
from urllib.request import Request, urlopen


def get_rows(endpoint, field):
    request = Request(
        f"https://fantasy.premierleague.com/api/{endpoint}",
        headers={"User-Agent": "Mozilla/5.0"},
    )
    for attempt in range(1, 5):
        try:
            with urlopen(request, timeout=30) as response:
                payload = json.load(response)
            if not isinstance(payload, dict) or not isinstance(payload.get(field), list):
                raise ValueError(f"expected a list in {field!r}")
            return payload
        except (OSError, HTTPException, ValueError) as error:
            if attempt == 4:
                raise RuntimeError(f"{endpoint} failed: {error}") from error
            time.sleep(2 * attempt)


def player_history(player_id):
    payload = get_rows(f"element-summary/{player_id}/", "history")
    if not payload["history"]:
        raise ValueError(f"player {player_id} has no history")
    return player_id, payload["history"]


def fetch(folder):
    folder.mkdir(parents=True, exist_ok=True)
    bootstrap = get_rows("bootstrap-static/", "elements")
    players = [p["id"] for p in bootstrap["elements"] if p["minutes"] >= 270]
    if not players:
        raise ValueError("bootstrap-static/ returned no eligible players")
    print(len(players), flush=True)
    workers = ThreadPoolExecutor(max_workers=4)
    try:
        histories = dict(workers.map(player_history, players))
    finally:
        workers.shutdown(cancel_futures=True)
    for filename, data in (("boot.json", bootstrap), ("hist.json", histories)):
        with (folder / filename).open("w") as output:
            json.dump(data, output)
    print("0 missing")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    try:
        fetch(parser.parse_args().folder)
    except (RuntimeError, OSError, KeyError, TypeError, ValueError) as error:
        parser.exit(1, f"Fetch failed: {error}\n")
