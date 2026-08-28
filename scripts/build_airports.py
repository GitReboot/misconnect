"""
Build data/airports.json: code -> { city, state, mct, flights }.

City names come from the BTS files themselves, so they're authoritative and free.

Minimum connection time (MCT) is the shortest connection an airline will sell at
an airport. It's the floor we subtract from scheduled connection time:

    slack = scheduled connection - MCT

IMPORTANT: none of these are derived from data, and none are authoritative.

BTS publishes flight performance, not connection rules. Real MCTs are set per
carrier, per terminal pair, and per domestic/international combination — United
at ORD differs from American at ORD, and a same-concourse connection differs from
one requiring a terminal change. Those tables live in OAG and airline reservation
systems and aren't freely redistributable.

So every value below is a hand-entered approximation of a typical
domestic-to-domestic figure, and every airport is flagged `mctApprox: true`. The
UI surfaces the number as an editable assumption rather than a fact, because the
honest position is "here is what we assumed, change it if you know better".
"""

from __future__ import annotations

import json
import zipfile
from pathlib import Path

import pandas as pd

RAW = Path("data/raw")
OUT = Path("data/airports.json")
DEFAULT_MCT = 35

# Approximate domestic->domestic minimum connection times, in minutes.
# Larger for airports where connections routinely mean changing terminals.
MCT = {
    "ATL": 38, "ORD": 45, "DFW": 45, "DEN": 40, "CLT": 35, "LAX": 55,
    "SEA": 42, "EWR": 50, "LGA": 42, "JFK": 60, "PHX": 38, "IAH": 45,
    "MSP": 38, "DTW": 38, "SLC": 38, "BOS": 42, "SFO": 50, "MIA": 48,
    "PHL": 42, "LAS": 42, "MCO": 42, "BWI": 32, "DCA": 32, "IAD": 48,
    "MDW": 32, "FLL": 40, "TPA": 35, "SAN": 35, "PDX": 35, "STL": 30,
    "BNA": 35, "AUS": 35, "RDU": 30, "CVG": 35, "CLE": 30, "PIT": 30,
    "IND": 30, "MCI": 35, "SAT": 35, "SMF": 30, "HOU": 35, "DAL": 30,
    "OAK": 35, "SJC": 35, "MKE": 30, "CMH": 30, "JAX": 30, "ONT": 30,
    "BUF": 30, "ABQ": 32, "OKC": 30, "TUL": 30, "OMA": 30, "BOI": 32,
    "ANC": 40, "HNL": 45, "SJU": 45, "PBI": 35, "RSW": 35, "MSY": 35,
}


def main() -> None:
    frames = []
    for z in sorted(RAW.glob("*.zip")):
        with zipfile.ZipFile(z) as zf:
            name = next(n for n in zf.namelist() if n.endswith(".csv"))
            with zf.open(name) as f:
                frames.append(
                    pd.read_csv(f, usecols=["Origin", "OriginCityName", "OriginState"], low_memory=False)
                )
        break  # one month is plenty: the airport list barely changes month to month

    df = pd.concat(frames)
    counts = df["Origin"].value_counts()
    meta = df.drop_duplicates("Origin").set_index("Origin")

    airports = {}
    for code, row in meta.iterrows():
        city = str(row["OriginCityName"])
        airports[code] = {
            # "Milwaukee, WI" -> "Milwaukee"
            "city": city.split(",")[0].strip(),
            "state": str(row["OriginState"]),
            "mct": MCT.get(code, DEFAULT_MCT),
            # Every value is an approximation — the hand-entered ones no less than
            # the defaults. Flagging only the fallbacks implied the rest were exact.
            "mctApprox": True,
            "mctSource": "typical" if code in MCT else "default",
            "flights": int(counts.get(code, 0)),
        }

    OUT.write_text(json.dumps(airports, separators=(",", ":"), sort_keys=True), encoding="utf-8")
    sized = OUT.stat().st_size / 1024
    print(f"airports        : {len(airports):,}")
    print(f"typical MCT set : {sum(1 for a in airports.values() if a['mctSource'] == 'typical'):,}")
    print(f"default 35 min  : {sum(1 for a in airports.values() if a['mctSource'] == 'default'):,}")
    print(f"written         : {OUT} ({sized:.0f} KB)")

    busiest = sorted(airports.items(), key=lambda kv: -kv[1]["flights"])[:8]
    print("\nbusiest:")
    for code, a in busiest:
        flag = "" if a["mctSource"] == "typical" else "  (default)"
        print(f"  {code}  {a['city']:<16} MCT {a['mct']:>2}m  {a['flights']:>6,} departures/mo{flag}")


if __name__ == "__main__":
    main()
