"use client";

import { DelayHistogram, type Bucket } from "./DelayHistogram";
import { Arrow } from "./Route";
import type { Itinerary, RiskAssessment } from "@/lib/types";

const money = (n: number) => `$${Math.round(n)}`;
const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

const BASIS_LABEL: Record<string, string> = {
  seasonal: "same airport, airline, hour & season",
  cell: "same airport, airline & hour",
  airportCarrier: "same airport & airline",
  airport: "airport average",
  none: "no data",
};

export function ItineraryCard({
  itinerary,
  assessment,
  buckets,
  disruptionCost,
  isCheapest,
  isBest,
}: {
  itinerary: Itinerary;
  assessment: RiskAssessment;
  buckets: Bucket[] | null;
  disruptionCost: number;
  isCheapest: boolean;
  isBest: boolean;
}) {
  // pDisruption is independent of the cost assumption, so the slider recomputes
  // this locally with no server round trip.
  const expected = assessment.fare + assessment.pDisruption * disruptionCost;
  const premium = expected - assessment.fare;
  const connection = assessment.connections[0];
  const stops = itinerary.legs.map((l) => l.origin).concat(itinerary.legs.at(-1)!.dest);

  return (
    <article
      className={`rounded-xl border p-4 transition ${
        isBest
          ? "border-neutral-900 dark:border-white"
          : "border-neutral-200 dark:border-neutral-800"
      }`}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">
            {stops.map((code, i) => (
              <span key={i}>
                {i > 0 && <Arrow className="mx-[0.2em] text-neutral-400" />}
                {code}
              </span>
            ))}
          </p>
          <p className="mt-0.5 text-xs text-neutral-500">
            {itinerary.legs
              .map((l) => `${l.carrier}${l.flightNumber} ${clock(l.depMinutes)}`)
              .join("  ·  ")}
            {itinerary.legs.length === 1 && "  ·  nonstop"}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-lg font-semibold tabular-nums">{money(assessment.fare)}</p>
          <p className="text-[10px] uppercase tracking-wide text-neutral-400">fare</p>
        </div>
      </header>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {isBest && (
          <span className="rounded-full bg-neutral-900 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-white dark:bg-white dark:text-neutral-900">
            Best value
          </span>
        )}
        {isCheapest && !isBest && (
          <span className="rounded-full border border-[#d03b3b] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[#d03b3b]">
            Cheapest — but see below
          </span>
        )}
      </div>

      {/* The number the whole app exists to produce. */}
      <div className="mt-3 grid grid-cols-3 gap-3 rounded-lg bg-neutral-50 p-3 dark:bg-neutral-900/40">
        <Stat label="Disruption risk" value={`${(assessment.pDisruption * 100).toFixed(0)}%`} />
        <Stat label="Risk cost" value={money(premium)} />
        <Stat label="True cost" value={money(expected)} emphasis />
      </div>

      {connection && (
        <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-300">
          <span className="font-medium">{connection.connectionMinutes} min</span> at{" "}
          {connection.airport}, minus a {connection.mct} min minimum connection
          {connection.mctApprox && "*"} ={" "}
          <span className="font-medium">
            {connection.slack} min of slack
          </span>
          .{" "}
          {connection.slack <= 0
            ? "That's below the legal minimum — treat it as a miss."
            : `${(connection.pMisconnect * 100).toFixed(0)}% of inbound flights arrive late enough to break it.`}
        </p>
      )}

      {buckets && connection && (
        <div className="mt-3">
          <DelayHistogram
            buckets={buckets}
            slackMinutes={connection.slack}
            pMisconnect={connection.pMisconnect}
          />
        </div>
      )}

      {connection && (
        <p className="mt-2 text-[10px] text-neutral-400">
          Based on {connection.samples.toLocaleString()} historical flights ·{" "}
          {BASIS_LABEL[connection.basis]}
          {connection.mctApprox && " · *connection minimum is approximate"}
        </p>
      )}
    </article>
  );
}

function Stat({ label, value, emphasis }: { label: string; value: string; emphasis?: boolean }) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-wide text-neutral-400">{label}</p>
      <p className={`tabular-nums ${emphasis ? "text-lg font-semibold" : "text-base"}`}>{value}</p>
    </div>
  );
}
