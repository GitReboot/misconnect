# Misconnect

**Will you actually make it?**

**Every travel site sorts by price. None of them ask whether you'll make the connection.**

Pick a connection — airport, airline, departure hour, layover length — and get the
probability you miss it, drawn from **24.4 million real US flights**. Then price that
risk in dollars, and if it does go wrong, see exactly what you're owed and draft the claim.

Built for the DevFest DC 2026 Build-a-thon.

## The number it exists to produce

```
ord-tight        $189   51.7% disruption   true cost $422
clt-comfortable  $258    5.9% disruption   true cost $285

The $189 fare saves $69 up front and costs $137 more once risk is priced.
```

## What the data says

Two findings from the aggregate that drive the product:

**Time of day dominates.** Same 50-minute connection at ORD, same airline:
6.8% miss rate off an 06:00 inbound, 47.9% off an 18:00 one. Aircraft fall behind as
the day compounds.

**Summer is the bad season, not winter.** Delays past 30 minutes run ~12.7pp higher
in Jun–Aug than Dec–Feb across major hubs (DEN +20pp, EWR +19pp), and summer
cancellations are higher too in 8 of 9 hubs tested. Convective thunderstorms plus peak
volume beat snow. MSP is the lone winter-dominated exception.

## How it works

- **`scripts/build_aggregate.py`** — 42 monthly BTS files → a histogram of *signed*
  arrival delay per (airport, carrier, hour, season), plus cancellation counts.
  `ArrDelayMinutes` clips negatives to zero and would hide the fact that most flights
  arrive early, so we use `ArrDelay`.
- **`lib/risk.ts`** — `slack = connection − MCT`, then `P(delay > slack)` read straight
  off the empirical distribution. Four fallback tiers (season → hour → carrier →
  airport) with minimum sample counts, so a rare route can't report 100% risk off three
  flights.
- **`data/rights.json`** — hand-curated entitlements with a citation on every line.

## Deliberate choices

**No live flight-search API.** OAuth plus sandbox data for the least interesting part of
the app. The risk scoring runs on real history regardless of where fares came from.

**The aggregate never reaches the browser.** 4.5 MB server-side; the client posts a
connection and gets a probability. Verified: no cell key or count signature appears in
the production client bundle.

**No AI decides what you're owed.** Ask a chatbot about a delayed US flight and it will
quote $200–$775 compensation tiers with total confidence — those came from a rulemaking
the DOT *withdrew* and were never law. The rights table is hand-written with citations;
the model only drafts prose from an entitlement you pick.

**In-force vs pending is tracked separately.** EU261's reform passed 7 July 2026 (646
votes to 12, amounts unchanged, 3-hour trigger kept) but doesn't take effect until H2
2027. Presenting it as current law would be wrong in the other direction.

**Model fallback chain.** On 27 Aug 2026 the `gemini-flash-latest` alias 503'd for over
an hour while `gemini-3.5-flash` answered fine — the outage was in alias routing. Anything
pinned to one model ID would have been dead. See `lib/gemini.ts`.

## Setup

```bash
cp .env.local.example .env.local   # add a Gemini key (billing enabled)
npm install
npm run dev
```

Rebuilding the data (only needed if you want different months):

```bash
# download BTS monthly files into data/raw/ first — see scripts/fetch.sh
python scripts/build_aggregate.py 2023_1 2023_2 ... 2026_6
python scripts/build_airports.py
python scripts/build_options.py
```

## Stack

Next.js 16 · Recharts · Gemini (NL parsing + claim drafting only) · Cloud Run.
No database — the aggregate is a static file read at startup.

## Caveats worth stating out loud

- Connections are treated as **independent**, so on a weather day the real risk is
  *higher* than shown. This is a floor, not a ceiling.
- Minimum connection times are approximate for all but 60 airports; published MCTs vary
  by terminal and carrier and aren't freely redistributable. The UI flags approximations.
- Fares are representative, not live.
- The tail calculation biases slightly optimistic — a histogram bin counts toward the
  tail only if its whole range sits above the slack threshold.
