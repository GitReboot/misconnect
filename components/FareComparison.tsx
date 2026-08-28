"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ItineraryCard } from "./ItineraryCard";
import type { Bucket } from "./DelayHistogram";
import type { Itinerary, RiskAssessment, Season } from "@/lib/types";

interface AssessResponse {
  season: Season | null;
  assessed: RiskAssessment[];
  distributions: Record<string, Bucket[] | null>;
  itineraries: Itinerary[];
}

const SEASONS: { value: Season; label: string }[] = [
  { value: "win", label: "Winter" },
  { value: "spr", label: "Spring" },
  { value: "sum", label: "Summer" },
  { value: "fal", label: "Fall" },
];

const money = (n: number) => `$${Math.round(n)}`;

/**
 * A worked example: four real DCA-Denver options, ranked by what they actually
 * cost once the disruption risk is priced. Secondary to the itinerary checker —
 * most people arrive wanting to know about a specific flight, not to browse.
 */
export function FareComparison() {
  const [season, setSeason] = useState<Season>("sum");
  const [disruptionCost, setDisruptionCost] = useState(450);
  const [data, setData] = useState<AssessResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (s: Season) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/assess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ season: s }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to score itineraries.");
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(season);
  }, [season, load]);

  // Ranking shifts with the cost assumption, so it's recomputed locally as the
  // slider moves — pDisruption itself never changes, so no round trip is needed.
  const ranked = useMemo(() => {
    if (!data) return [];
    return [...data.assessed]
      .map((a) => ({ a, expected: a.fare + a.pDisruption * disruptionCost }))
      .sort((x, y) => x.expected - y.expected);
  }, [data, disruptionCost]);

  const best = ranked[0]?.a;
  const cheapest = useMemo(
    () => (data ? [...data.assessed].sort((x, y) => x.fare - y.fare)[0] : undefined),
    [data],
  );
  const trap = best && cheapest && best.itineraryId !== cheapest.itineraryId;
  const byId = useMemo(
    () => Object.fromEntries((data?.itineraries ?? []).map((i) => [i.id, i])),
    [data],
  );

  return (
    <section className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <span className="text-[10px] uppercase tracking-wide text-neutral-400">Travelling in</span>
          <div className="mt-1 flex gap-1">
            {SEASONS.map((s) => (
              <button
                key={s.value}
                onClick={() => setSeason(s.value)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs transition ${
                  season === s.value
                    ? "border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-900"
                    : "border-neutral-200 text-neutral-500 hover:border-neutral-400 dark:border-neutral-700"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className="min-w-[190px] flex-1">
          <span className="text-[10px] uppercase tracking-wide text-neutral-400">
            A missed connection costs me {money(disruptionCost)}
          </span>
          <input
            type="range"
            min={100}
            max={1500}
            step={50}
            value={disruptionCost}
            onChange={(e) => setDisruptionCost(Number(e.target.value))}
            className="mt-2 w-full accent-neutral-900 dark:accent-white"
          />
        </div>
      </div>

      {loading && <p className="mt-4 text-sm text-neutral-400">Scoring…</p>}
      {error && <p className="mt-4 text-sm text-[#d03b3b]">{error}</p>}

      {!loading && trap && cheapest && best && (
        <div className="mt-4 rounded-xl border border-[#d03b3b] bg-[#d03b3b]/5 p-4">
          <p className="text-sm leading-relaxed">
            The cheapest fare is <span className="font-semibold">{money(best.fare - cheapest.fare)} less</span>{" "}
            up front — but carries a{" "}
            <span className="font-semibold">{(cheapest.pDisruption * 100).toFixed(0)}% chance of disruption</span>.
            Priced in, it costs{" "}
            <span className="font-semibold text-[#d03b3b]">
              {money(
                cheapest.fare +
                  cheapest.pDisruption * disruptionCost -
                  (best.fare + best.pDisruption * disruptionCost),
              )}{" "}
              more
            </span>{" "}
            than the sensible one.
          </p>
        </div>
      )}

      <div className="mt-4 space-y-3">
        {ranked.map(({ a }) => (
          <ItineraryCard
            key={a.itineraryId}
            itinerary={byId[a.itineraryId]}
            assessment={a}
            buckets={data?.distributions[a.itineraryId] ?? null}
            disruptionCost={disruptionCost}
            isCheapest={a.itineraryId === cheapest?.itineraryId}
            isBest={a.itineraryId === best?.itineraryId}
          />
        ))}
      </div>
    </section>
  );
}
