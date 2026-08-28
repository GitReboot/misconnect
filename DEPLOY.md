# Deploying to Cloud Run

## Why Cloud Run

Risk lookups are sub-50ms, but the Gemini calls (NL parsing, claim drafting) can run
long when the API is degraded — and it was, for over an hour on 27 Aug 2026. Cloud Run's
`--timeout 300` removes the ceiling that Vercel/Netlify free tiers impose at 10s.

The 4.5 MB delay aggregate is parsed into memory at startup, hence `--memory 1Gi`.

## One-time setup (do this before the event, not on venue wifi)

**1. Install the gcloud CLI** — https://cloud.google.com/sdk/docs/install

```bash
gcloud auth login
gcloud config set project YOUR_PROJECT_ID
```

**2. Enable the APIs** (~2 min, once per project):

```bash
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com
```

**3. Confirm billing is attached** to the project. Cloud Run scales to zero and has a
standing free tier; a demo app costs approximately nothing.

## Deploy

```bash
./deploy.sh
```

Reads everything from `.env.local`, so there's one source of truth. Prints the public
URL when it finishes. First deploy takes ~4–6 minutes (image build); later ones ~2.

Overrides:

```bash
SERVICE=misconnect REGION=us-east1 ./deploy.sh
```

## How env vars work here

Two different mechanisms, and mixing them up is the most likely deploy bug:

| Variable | Mechanism | Why |
|---|---|---|
| `GEMINI_API_KEY` | `--set-env-vars` | Read server-side at request time. Never reaches the browser. |

There are no `NEXT_PUBLIC_*` variables in this app — nothing is client-configured.

## Verifying a deploy

```bash
URL=$(gcloud run services describe misconnect --region us-east1 --format='value(status.url)')
curl -s -o /dev/null -w "%{http_code}\n" "$URL"                       # expect 200
curl -s -X POST "$URL/api/research" -H 'Content-Type: application/json' \
  -d '{"kind":"company","company":"Mapbox"}' | head -c 200            # expect JSON with sources
```

Then open the URL on a phone **over cellular, not wifi** — that proves it's genuinely
public and not just reachable on the local network.

## Notes

- **Region `us-east1`** is closest to Arlington VA.
- **`--min-instances 0`** means it scales to zero and costs nothing idle, at the price of
  a cold start (~2–4s) on the first hit. If you want the demo instant, set
  `--min-instances 1` on the morning of the event and back to 0 afterwards.
- **No database, no auth, no per-user state.** Nothing to secure or expire.
- **Gemini is optional at runtime.** Risk scoring works with no API key at all; only the
  NL input and claim letter need one, and both degrade with a visible error rather than
  breaking the page.

## Teardown

```bash
gcloud run services delete misconnect --region us-east1
```
