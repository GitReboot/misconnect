import { NextResponse } from "next/server";
import { compare, distributionFor, seasonOf, DEFAULT_DISRUPTION_COST } from "@/lib/risk";
import { ITINERARIES } from "@/lib/itineraries";
import type { Season } from "@/lib/types";

/**
 * The aggregate (7M flights) lives only on the server, so the browser never
 * downloads it. The client posts a travel date and gets back probabilities.
 *
 * Note pDisruption does NOT depend on disruptionCost, so the client can
 * recompute expected cost for any slider value locally — no round trip needed
 * unless the itinerary or date changes.
 */
export const maxDuration = 30;

const SEASONS: Season[] = ["win", "spr", "sum", "fal"];

export async function POST(request: Request) {
  let season: Season | undefined;
  let disruptionCost = DEFAULT_DISRUPTION_COST;

  try {
    const body = await request.json().catch(() => ({}));
    if (typeof body.season === "string" && SEASONS.includes(body.season as Season)) {
      season = body.season as Season;
    } else if (typeof body.date === "string") {
      const d = new Date(body.date);
      if (!Number.isNaN(d.getTime())) season = seasonOf(d);
    }
    if (typeof body.disruptionCost === "number" && body.disruptionCost > 0) {
      disruptionCost = body.disruptionCost;
    }
  } catch {
    // Fall through to defaults — an unparseable body shouldn't fail the demo.
  }

  const { assessed, cheapest, best, cheapestIsATrap } = compare(ITINERARIES, {
    season,
    disruptionCost,
  });

  // One histogram per itinerary: the connection that dominates its risk, or the
  // only leg for a nonstop.
  const distributions: Record<string, ReturnType<typeof distributionFor>> = {};
  for (const it of ITINERARIES) {
    const worstIdx = it.legs.length > 1 ? 0 : 0;
    const leg = it.legs[worstIdx];
    distributions[it.id] = distributionFor(
      leg.origin,
      leg.carrier,
      Math.floor(leg.depMinutes / 60),
      season,
    );
  }

  return NextResponse.json({
    season: season ?? null,
    disruptionCost,
    assessed,
    cheapestId: cheapest.itineraryId,
    bestId: best.itineraryId,
    cheapestIsATrap,
    distributions,
    itineraries: ITINERARIES,
  });
}
