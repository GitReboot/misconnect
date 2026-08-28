import { NextResponse } from "next/server";
import { assessConnection, assess, distributionFor, seasonOf, mctFor } from "@/lib/risk";
import type { Leg } from "@/lib/types";

/**
 * Scores an itinerary the way it appears on a booking: a list of flights with
 * times. Connections, slack and risk are all derived — the user never has to
 * work out a layover length or know what a minimum connection time is.
 */
export const maxDuration = 30;

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

function toMinutes(hhmm: string): number | null {
  const m = HHMM.exec(hhmm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const date = typeof body.date === "string" ? new Date(body.date) : null;
    const season = date && !Number.isNaN(date.getTime()) ? seasonOf(date) : undefined;

    const rawLegs = Array.isArray(body.legs) ? body.legs : [];
    if (rawLegs.length < 1) {
      return NextResponse.json({ error: "Add at least one flight." }, { status: 400 });
    }

    const legs: Leg[] = [];
    for (const [i, r] of rawLegs.entries()) {
      const dep = toMinutes(String(r.dep ?? ""));
      const arr = toMinutes(String(r.arr ?? ""));
      const origin = String(r.origin ?? "").toUpperCase();
      const dest = String(r.dest ?? "").toUpperCase();
      const carrier = String(r.carrier ?? "").toUpperCase();

      if (!origin || !dest || !carrier || dep === null || arr === null) {
        return NextResponse.json(
          { error: `Flight ${i + 1} is missing something — airline, airports and both times are needed.` },
          { status: 400 },
        );
      }
      legs.push({ carrier, origin, dest, flightNumber: String(r.flightNumber ?? ""), depMinutes: dep, arrMinutes: arr });
    }

    // Catch the mistake before the maths does: leg 2 must leave from where leg 1 lands.
    for (let i = 0; i < legs.length - 1; i++) {
      if (legs[i].dest !== legs[i + 1].origin) {
        return NextResponse.json(
          {
            error: `Flight ${i + 1} lands at ${legs[i].dest} but flight ${i + 2} departs from ${legs[i + 1].origin}.`,
          },
          { status: 400 },
        );
      }
    }

    // MCT is an assumption, not a fact — it varies by carrier and terminal and
    // isn't in any public dataset. The client can override it per connection.
    const overrides: Record<number, number> = {};
    if (body.mctOverrides && typeof body.mctOverrides === "object") {
      for (const [k, v] of Object.entries(body.mctOverrides)) {
        const n = Number(v);
        if (Number.isFinite(n) && n >= 10 && n <= 180) overrides[Number(k)] = Math.round(n);
      }
    }

    const assessment = assess({ id: "user", fare: 0, legs }, { season });

    // Recompute any connection whose MCT the user changed.
    for (let i = 0; i < assessment.connections.length; i++) {
      if (overrides[i] === undefined) continue;
      const inbound = legs[i];
      const outbound = legs[i + 1];
      let gapM = outbound.depMinutes - inbound.arrMinutes;
      if (gapM < 0) gapM += 24 * 60;
      // Pass the override into the risk engine so pMisconnect is recomputed
      // against the new slack — patching slack alone left a stale probability.
      assessment.connections[i] = assessConnection(
        inbound.origin,
        inbound.carrier,
        Math.floor(inbound.depMinutes / 60),
        inbound.dest,
        gapM,
        season,
        overrides[i],
        { carrier: outbound.carrier, depHour: Math.floor(outbound.depMinutes / 60) },
      );
    }

    // Overall probability has to follow the overridden connections.
    let pFine = 1;
    for (const c of assessment.connections) {
      pFine *= (1 - c.pInboundCancelled) * (1 - c.pOutboundCancelled) * (1 - c.pMisconnect);
    }
    if (assessment.connections.length > 0) assessment.pDisruption = 1 - pFine;

    // One histogram per connection: the distribution of the INBOUND leg, which is
    // the flight whose lateness decides whether you make it.
    const distributions = assessment.connections.map((_, i) => {
      const inbound = legs[i];
      return distributionFor(
        inbound.origin,
        inbound.carrier,
        Math.floor(inbound.depMinutes / 60),
        season,
      );
    });

    return NextResponse.json({
      season: season ?? null,
      legs,
      connections: assessment.connections,
      distributions,
      pDisruption: assessment.pDisruption,
      mcts: legs.slice(0, -1).map((l) => ({ airport: l.dest, ...mctFor(l.dest) })),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Couldn't score that itinerary.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
