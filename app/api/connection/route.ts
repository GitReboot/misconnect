import { NextResponse } from "next/server";
import { assessConnection, distributionFor, DEFAULT_DISRUPTION_COST } from "@/lib/risk";
import type { Season } from "@/lib/types";

/** Scores one connection — the only thing that actually determines misconnect risk. */
export const maxDuration = 30;

const SEASONS: Season[] = ["win", "spr", "sum", "fal"];

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const origin = String(body.origin ?? "").toUpperCase();
    const carrier = String(body.carrier ?? "").toUpperCase();
    const hour = Number(body.hour);
    const connectionAirport = String(body.connectionAirport ?? "").toUpperCase();
    const connectionMinutes = Number(body.connectionMinutes);
    const season = SEASONS.includes(body.season) ? (body.season as Season) : undefined;

    if (!origin || !carrier || !connectionAirport) {
      return NextResponse.json({ error: "Need origin, carrier and connection airport." }, { status: 400 });
    }
    if (!Number.isFinite(hour) || hour < 0 || hour > 23) {
      return NextResponse.json({ error: "Hour must be 0-23." }, { status: 400 });
    }
    if (!Number.isFinite(connectionMinutes) || connectionMinutes <= 0) {
      return NextResponse.json({ error: "Connection time must be positive." }, { status: 400 });
    }

    const risk = assessConnection(origin, carrier, hour, connectionAirport, connectionMinutes, season);
    const buckets = distributionFor(origin, carrier, hour, season);

    // Same shape as the itinerary cards: probability, then what it's worth.
    const pBad = risk.pInboundCancelled + (1 - risk.pInboundCancelled) * risk.pMisconnect;

    return NextResponse.json({
      risk,
      buckets,
      pDisruption: pBad,
      defaultDisruptionCost: DEFAULT_DISRUPTION_COST,
      season: season ?? null,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to score the connection.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
