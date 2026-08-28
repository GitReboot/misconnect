"""
Build data/routes.json — median scheduled duration per route, so arrival times
can be filled in automatically.

The subtlety is time zones. A DCA->ORD flight blocks about 2h05, but Chicago is
an hour behind Washington, so it lands at 18:45 local off a 17:40 departure, not
19:45. Rather than carry a timezone database, we take the median of

    CRSArrTime - CRSDepTime

directly in LOCAL CLOCK minutes, wrapping past midnight. Both fields are local to
their own airport, so the offset is baked into the number. Depart at X, arrive at
X + delta, in each airport's own local time — which is exactly how a booking
reads.

Median rather than mean: a handful of mis-keyed schedules would drag an average.
"""

from __future__ import annotations

import json
import zipfile
from collections import defaultdict
from pathlib import Path
from statistics import median

import pandas as pd

RAW = Path("data/raw")
OUT = Path("data/routes.json")
MIN_FLIGHTS = 20


def hhmm_to_minutes(series: pd.Series) -> pd.Series:
    v = series.fillna(0).astype(int)
    return (v // 100) % 24 * 60 + v % 100


def main() -> None:
    gaps: dict[str, list[int]] = defaultdict(list)

    files = sorted(RAW.glob("*.zip"))
    # Twelve months is ample for a schedule median and keeps the run quick.
    for path in files[-12:]:
        with zipfile.ZipFile(path) as z:
            name = next(n for n in z.namelist() if n.endswith(".csv"))
            with z.open(name) as f:
                df = pd.read_csv(
                    f,
                    usecols=["Origin", "Dest", "CRSDepTime", "CRSArrTime", "Cancelled"],
                    low_memory=False,
                )

        df = df[(df["Cancelled"].fillna(0) != 1) & df["Origin"].notna() & df["Dest"].notna()]
        dep = hhmm_to_minutes(df["CRSDepTime"])
        arr = hhmm_to_minutes(df["CRSArrTime"])
        delta = arr - dep
        delta = delta.where(delta > 0, delta + 24 * 60)  # wrap over midnight

        # Anything beyond 12 hours on a US domestic leg is a data artefact.
        keep = (delta > 20) & (delta < 12 * 60)
        for route, d in zip((df["Origin"] + "|" + df["Dest"])[keep], delta[keep]):
            gaps[route].append(int(d))

        print(f"  {path.stem}: {len(gaps):,} routes so far")

    routes = {
        route: int(median(vals))
        for route, vals in gaps.items()
        if len(vals) >= MIN_FLIGHTS
    }

    OUT.write_text(json.dumps(routes, separators=(",", ":"), sort_keys=True), encoding="utf-8")
    print(f"\nroutes kept : {len(routes):,} (>= {MIN_FLIGHTS} flights)")
    print(f"written     : {OUT} ({OUT.stat().st_size / 1024:.0f} KB)")

    print("\nspot check (local clock offset, minutes):")
    for r in ["DCA|ORD", "ORD|DEN", "DCA|DEN", "JFK|LAX", "LAX|JFK", "SEA|BOS"]:
        if r in routes:
            m = routes[r]
            print(f"  {r:10} {m:>4} min  -> depart 17:40, arrive {(17 * 60 + 40 + m) // 60 % 24:02d}:{(17 * 60 + 40 + m) % 60:02d}")


if __name__ == "__main__":
    main()
