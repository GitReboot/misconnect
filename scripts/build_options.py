"""
Build data/options.json — everything the connection-checker dropdowns need.

Derived from the aggregate itself, so the UI can only offer combinations we
actually have data for. Picking an airport narrows the airline list to carriers
that really fly there, and picking both narrows the hours. No dead ends, and no
"no data" states to design around.
"""

from __future__ import annotations

import json
from collections import defaultdict
from pathlib import Path

AGG = Path("data/delay-aggregate.json")
AIRPORTS = Path("data/airports.json")
OUT = Path("data/options.json")

# BTS reports the operating carrier code; these are the ones a US traveller sees.
CARRIER_NAMES = {
    "AA": "American", "AS": "Alaska", "B6": "JetBlue", "DL": "Delta",
    "F9": "Frontier", "G4": "Allegiant", "HA": "Hawaiian", "NK": "Spirit",
    "UA": "United", "WN": "Southwest", "9E": "Endeavor (Delta Connection)",
    "OO": "SkyWest", "YX": "Republic", "MQ": "Envoy (American Eagle)",
    "OH": "PSA (American Eagle)", "QX": "Horizon (Alaska)", "YV": "Mesa",
    "ZW": "Air Wisconsin", "C5": "CommuteAir", "EM": "Empire", "PT": "Piedmont",
    "AX": "Trans States", "KS": "Peninsula", "9K": "Cape Air", "VX": "Virgin America",
    "G7": "GoJet", "CP": "Compass", "EV": "ExpressJet", "4B": "Boutique",
}


def main() -> None:
    agg = json.loads(AGG.read_text(encoding="utf-8"))
    airports_meta = json.loads(AIRPORTS.read_text(encoding="utf-8"))

    # Only offer an (airport, carrier, hour) we can actually answer for.
    hours_by: dict[str, set[int]] = defaultdict(set)
    carriers_by: dict[str, set[str]] = defaultdict(set)
    seen_carriers: set[str] = set()

    for key in agg["cells"]:
        origin, carrier, hour = key.split("|")
        carriers_by[origin].add(carrier)
        hours_by[f"{origin}|{carrier}"].add(int(hour))
        seen_carriers.add(carrier)

    # Airports ordered by traffic so the useful ones surface first in a picker.
    airports = sorted(
        (
            {
                "code": code,
                "city": meta["city"],
                "state": meta["state"],
                "mct": meta["mct"],
                "mctApprox": meta["mctApprox"],
            }
            for code, meta in airports_meta.items()
            if code in carriers_by
        ),
        key=lambda a: -airports_meta[a["code"]]["flights"],
    )

    carriers = sorted(
        ({"code": c, "name": CARRIER_NAMES.get(c, c)} for c in seen_carriers),
        key=lambda c: (c["name"] == c["code"], c["name"]),
    )

    out = {
        "airports": airports,
        "carriers": carriers,
        "carriersByAirport": {k: sorted(v) for k, v in carriers_by.items()},
        "hoursByAirportCarrier": {k: sorted(v) for k, v in hours_by.items()},
    }
    OUT.write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")

    print(f"airports with data : {len(airports):,}")
    print(f"carriers           : {len(carriers):,}")
    print(f"named carriers     : {sum(1 for c in carriers if c['name'] != c['code']):,}")
    print(f"written            : {OUT} ({OUT.stat().st_size/1024:.0f} KB)")
    print("\nbusiest airports:", ", ".join(a["code"] for a in airports[:10]))


if __name__ == "__main__":
    main()
