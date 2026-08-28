"""
Turn BTS On-Time Performance monthly files into a small aggregate the app can
ship and query instantly.

The app never touches raw rows. It needs, for a given inbound leg:

    P(arrival delay > slack)   -- read off an empirical distribution
    P(cancelled)

so we precompute a histogram of *signed* arrival delay per
(origin, carrier, departure-hour) cell, plus cancellation counts. At query time
that's an ECDF lookup: sum the buckets above the slack and divide by n.

Signed delay matters: ArrDelayMinutes clips negatives to 0, which would throw
away the fact that most flights arrive early and make every connection look
riskier than it is. We use ArrDelay.

Cells get thin fast, so two fallbacks are emitted alongside:
(origin, carrier) and (origin). The app walks down that chain until it finds a
cell with enough samples.

Usage:
    python scripts/build_aggregate.py 2025_7 2025_8 ... 2026_6
"""

from __future__ import annotations

import json
import sys
import zipfile
from collections import defaultdict
from pathlib import Path

import numpy as np
import pandas as pd

RAW = Path("data/raw")
OUT = Path("data/delay-aggregate.json")

# Upper edges of the arrival-delay histogram, in minutes. Bin 0 is "< -30"
# (very early) and the final bin is "> 180". Tighter resolution between 0 and 90
# because that's where realistic connection slack lives.
EDGES = [-30, -15, 0, 15, 30, 45, 60, 75, 90, 120, 150, 180]
N_BINS = len(EDGES) + 1

USECOLS = [
    "Reporting_Airline",
    "Origin",
    "Dest",
    "CRSDepTime",
    "ArrDelay",
    "DepDelay",
    "Cancelled",
    "Diverted",
    "FlightDate",
]

# Season matters and an annual average hides it. Measured across 42 months:
# SUMMER is the bad season, not winter — P(arr delay > 30m) runs ~12.7pp higher
# in Jun-Aug than Dec-Feb across major hubs (DEN +20pp, EWR +19pp), and summer
# cancellations are higher too in 8 of 9 hubs tested. Convective thunderstorms
# plus peak volume beat snow. MSP is the lone winter-dominated exception.
# Four buckets rather than twelve months keeps per-cell samples usable.
SEASONS = {
    12: "win", 1: "win", 2: "win",
    3: "spr", 4: "spr", 5: "spr",
    6: "sum", 7: "sum", 8: "sum",
    9: "fal", 10: "fal", 11: "fal",
}


def hour_of(crs_dep_time: pd.Series) -> pd.Series:
    """CRSDepTime is an hhmm integer (e.g. 1649 -> hour 16). 2400 means midnight."""
    return (crs_dep_time.fillna(0).astype(int) // 100) % 24


def blank() -> list[int]:
    # [n_completed, n_cancelled, n_diverted, ...arrival bins, ...departure bins]
    #
    # Departure delay is needed because the OUTBOUND flight leaving late buys you
    # time. Modelling only the inbound's lateness overstates misconnect risk:
    # the real question is P(inbound delay - outbound delay > slack).
    return [0, 0, 0] + [0] * N_BINS + [0] * N_BINS


def add_month(path: Path, seasonal, cells, ac, ap) -> int:
    with zipfile.ZipFile(path) as z:
        name = next(n for n in z.namelist() if n.endswith(".csv"))
        with z.open(name) as f:
            df = pd.read_csv(f, usecols=USECOLS, low_memory=False)

    df = df[df["Origin"].notna() & df["Reporting_Airline"].notna()]
    df["hour"] = hour_of(df["CRSDepTime"])
    month = pd.to_datetime(df["FlightDate"], errors="coerce").dt.month
    df["season"] = month.map(SEASONS).fillna("sum")

    cancelled = df["Cancelled"].fillna(0) == 1
    diverted = df["Diverted"].fillna(0) == 1
    # A cancelled or diverted flight has no meaningful arrival delay; both are
    # disruptions and are counted separately from the delay distribution.
    completed = ~cancelled & ~diverted & df["ArrDelay"].notna()

    df["bin"] = -1
    df.loc[completed, "bin"] = np.digitize(df.loc[completed, "ArrDelay"].to_numpy(), EDGES)

    # Departure delay is recorded for any flight that actually pushed back, which
    # includes some that were later diverted.
    departed = df["DepDelay"].notna() & ~cancelled
    df["depbin"] = -1
    df.loc[departed, "depbin"] = np.digitize(df.loc[departed, "DepDelay"].to_numpy(), EDGES)

    base = df["Origin"] + "|" + df["Reporting_Airline"] + "|" + df["hour"].astype(str)
    keys = [
        # Most specific first; the app walks down this chain until a cell has
        # enough samples.
        (seasonal, base + "|" + df["season"]),
        (cells, base),
        (ac, df["Origin"] + "|" + df["Reporting_Airline"]),
        (ap, df["Origin"]),
    ]

    for store, key in keys:
        grp = pd.DataFrame(
            {
                "key": key,
                "bin": df["bin"],
                "depbin": df["depbin"],
                "canc": cancelled.astype(int),
                "div": diverted.astype(int),
            }
        )
        for k, sub in grp.groupby("key", sort=False):
            rec = store[k]
            rec[1] += int(sub["canc"].sum())
            rec[2] += int(sub["div"].sum())

            done = sub[sub["bin"] >= 0]
            if not done.empty:
                counts = np.bincount(done["bin"].to_numpy(), minlength=N_BINS)
                rec[0] += int(counts.sum())
                for i, c in enumerate(counts):
                    if c:
                        rec[3 + i] += int(c)

            # Departure delays occupy the second half of the record. Needed because
            # an outbound leaving late is extra connection time, not a risk.
            dep = sub[sub["depbin"] >= 0]
            if not dep.empty:
                dcounts = np.bincount(dep["depbin"].to_numpy(), minlength=N_BINS)
                for i, c in enumerate(dcounts):
                    if c:
                        rec[3 + N_BINS + i] += int(c)

    return len(df)


def prune(store: dict, min_n: int) -> dict:
    """Drop cells too thin to say anything, and shrink the payload."""
    return {k: v for k, v in store.items() if v[0] + v[1] >= min_n}


def main(months: list[str]) -> None:
    seasonal: dict[str, list[int]] = defaultdict(blank)
    cells: dict[str, list[int]] = defaultdict(blank)
    ac: dict[str, list[int]] = defaultdict(blank)
    ap: dict[str, list[int]] = defaultdict(blank)

    total = 0
    for m in months:
        path = RAW / f"{m}.zip"
        if not path.exists():
            print(f"  skip {m}: not downloaded")
            continue
        n = add_month(path, seasonal, cells, ac, ap)
        total += n
        print(f"  {m}: {n:,} rows  (cells so far: {len(cells):,})")

    # Thin cells are noise — a 100% delay rate off 3 flights is worse than useless.
    seasonal_p = prune(seasonal, 30)
    cells_p, ac_p, ap_p = prune(cells, 30), prune(ac, 50), prune(ap, 100)

    out = {
        "meta": {
            "source": "BTS On-Time Reporting Carrier On-Time Performance",
            "months": months,
            "rows": total,
            "minSamples": {"seasonal": 30, "cell": 30, "airportCarrier": 50, "airport": 100},
            "seasons": {"win": "Dec-Feb", "spr": "Mar-May", "sum": "Jun-Aug", "fal": "Sep-Nov"},
        },
        "edges": EDGES,
        "schema": "[nCompleted, nCancelled, nDiverted, ...arrBins, ...depBins]",
        "nBins": N_BINS,
        "seasonal": seasonal_p,
        "cells": cells_p,
        "airportCarrier": ac_p,
        "airport": ap_p,
    }

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")

    mb = OUT.stat().st_size / 1048576
    print(f"\nrows processed : {total:,}")
    print(f"seasonal cells : {len(seasonal_p):,} of {len(seasonal):,}")
    print(f"cells kept     : {len(cells_p):,} of {len(cells):,}")
    print(f"airportCarrier : {len(ac_p):,}")
    print(f"airports       : {len(ap_p):,}")
    print(f"written        : {OUT}  ({mb:.1f} MB)")


if __name__ == "__main__":
    main(sys.argv[1:] or ["2026_6"])
