# Misconnect

**Will you make your connection?**

Every travel site sorts by price. None of them ask whether you'll actually make
the connection. Enter your itinerary — the flights as they appear on your booking —
and Misconnect tells you how often that first flight arrives late enough to miss
the next one, drawn from 24.4 million real US flights. It models the connecting
flight too, because an outbound running late hands you back time, and it separates
the three ways a connection fails: you land too late, the inbound never operates,
or the outbound never operates.

**Live:** https://misconnect-887362198556.us-east1.run.app

## Team

<!-- REQUIRED before submitting — fill in team name and your teammate -->
- **Team name:** _TBD_
- Suchir Vangaveeti — vangaveeti.v@northeastern.edu
- _teammate_ — _email_

## Run it

```bash
cp .env.local.example .env.local   # add a Gemini API key (optional — see below)
npm install
npm run dev                        # http://localhost:3000
```

**The risk engine needs no API key and no database.** It reads a precomputed
aggregate committed to `data/`. A Gemini key is only needed for the two optional
extras: natural-language itinerary input and the claim-letter drafter. Without one,
those two show an error and everything else works.

Deploy to Cloud Run:

```bash
./deploy.sh                        # prints the public URL
```

Rebuilding the flight data from source (not needed to run it):

```bash
./scripts/fetch.sh                                    # BTS monthly archives
python scripts/build_aggregate.py 2023_1 ... 2026_6   # delay distributions
python scripts/build_airports.py                      # airports + connection minimums
python scripts/build_routes.py                        # route durations
python scripts/build_options.py                       # dropdown data
```

## What it does

- Enter flights as they appear on a booking; layover, slack and risk are all derived
- **Arrival times fill in automatically** from 6,574 route medians
- **Three failure modes shown separately** with the probability of each
- **Delay histogram** for the inbound leg with your slack marked on it
- **Season-aware** — pick a real travel date and it uses that season's history
- **Passenger rights** for US / EU261 / UK261 / Canada, with a citation per line, plus
  a claim-letter drafter

## What we cut, and why

- **No live flight search.** Amadeus, Duffel and Skyscanner all mean OAuth plus
  sandbox data that isn't real anyway, for the least interesting part of the app. The
  risk scoring runs on real history regardless of where the fares came from.
- **No AI decides what you're owed.** The rights table is hand-written with citations.
  Ask a chatbot about a delayed US flight and it quotes $200–$775 compensation tiers
  that came from a rulemaking the DOT *withdrew* and were never law. The model only
  drafts the letter's prose from an entitlement you pick.
- **Not deployed to Vercel.** Grounded search takes 7–36s and the free-tier function
  cap is 10s. Cloud Run with `--timeout 300` instead.

## Known limitations

- **Connections are treated as independent.** On a systemic weather day both flights
  are late together, so the number shown is a floor, not a ceiling.
- **Minimum connection times are estimates, not sourced.** Real MCTs vary by carrier
  and terminal and live in OAG, which isn't freely redistributable. The UI marks them
  as editable assumptions rather than facts.
- **Fares in the worked example are representative, not live.**
- BTS data runs about two months behind, so "recent" means through June 2026.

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
