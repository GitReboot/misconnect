"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import options from "@/data/options.json";
import routes from "@/data/routes.json";
import { AirportCombobox } from "./AirportCombobox";
import { DelayHistogram, type Bucket } from "./DelayHistogram";
import { RiskBreakdown } from "./RiskBreakdown";
import { Route } from "./Route";
import type { ConnectionRisk, Leg, Season } from "@/lib/types";

interface Opt {
  carriers: { code: string; name: string }[];
  carriersByAirport: Record<string, string[]>;
}
const OPT = options as Opt;
const ROUTES = routes as Record<string, number>;

interface Row {
  carrier: string;
  origin: string;
  dest: string;
  dep: string;
  arr: string;
  /** True while the arrival time is derived; a manual edit clears it. */
  arrAuto: boolean;
}

interface Response {
  season: Season | null;
  legs: Leg[];
  connections: ConnectionRisk[];
  distributions: (Bucket[] | null)[];
  pDisruption: number;
}

const SEASON_LABEL: Record<Season, string> = {
  win: "December–February",
  spr: "March–May",
  sum: "June–August",
  fal: "September–November",
};

const toMin = (hhmm: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const toHHMM = (mins: number) =>
  `${String(Math.floor((mins % 1440) / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;

/**
 * Scheduled arrival, derived from the route's median duration. Both BTS times are
 * local to their own airport, so the timezone shift is already inside the number —
 * LAX->JFK is 511 local-clock minutes, which correctly lands the next morning.
 */
function deriveArrival(origin: string, dest: string, dep: string): string {
  const delta = ROUTES[`${origin}|${dest}`];
  const depMin = toMin(dep);
  if (!delta || depMin === null) return "";
  return toHHMM(depMin + delta);
}

const INITIAL: Row[] = [
  { carrier: "UA", origin: "DCA", dest: "ORD", dep: "17:40", arr: "18:59", arrAuto: true },
  { carrier: "UA", origin: "ORD", dest: "DEN", dep: "19:45", arr: "21:36", arrAuto: true },
];

function defaultDate() {
  const d = new Date();
  d.setMonth(d.getMonth() + 1);
  return d.toISOString().slice(0, 10);
}

export function ItineraryForm() {
  const [rows, setRows] = useState<Row[]>(INITIAL);
  const [date, setDate] = useState(defaultDate);
  const [data, setData] = useState<Response | null>(null);
  /** Per-connection MCT overrides, keyed by connection index. */
  const [mctOverrides, setMctOverrides] = useState<Record<number, number>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const update = (i: number, patch: Partial<Row>) =>
    setRows((prev) => {
      const next = prev.map((r, j) => (j === i ? { ...r, ...patch } : r));
      const row = next[i];

      // Re-derive the arrival whenever the route or departure changes, unless the
      // user has typed their own.
      if ((patch.origin || patch.dest || patch.dep) && row.arrAuto !== false) {
        const derived = deriveArrival(row.origin, row.dest, row.dep);
        if (derived) next[i] = { ...row, arr: derived, arrAuto: true };
      }
      // A connection must depart from where the previous flight landed.
      if (patch.dest && next[i + 1]) next[i + 1] = { ...next[i + 1], origin: patch.dest };
      return next;
    });

  const addLeg = () =>
    setRows((prev) => {
      const last = prev.at(-1)!;
      return [...prev, { carrier: last.carrier, origin: last.dest, dest: "", dep: "", arr: "", arrAuto: true }];
    });

  const removeLeg = (i: number) => setRows((prev) => prev.filter((_, j) => j !== i));

  const complete = rows.every((r) => r.carrier && r.origin && r.dest && r.dep && r.arr);

  const score = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/itinerary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, legs: rows, mctOverrides }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Couldn't score that itinerary.");
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [rows, date, mctOverrides]);

  useEffect(() => {
    if (!complete) return;
    const t = setTimeout(() => void score(), 250);
    return () => clearTimeout(t);
  }, [complete, score]);

  const verdict = useMemo(() => {
    if (!data) return null;
    const p = data.pDisruption;
    if (p >= 0.35) return { text: "This itinerary is a gamble", tone: "#d03b3b" };
    if (p >= 0.15) return { text: "Tight — have a backup plan", tone: "#ec835a" };
    return { text: "Comfortable", tone: "#0ca30c" };
  }, [data]);

  return (
    <section className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-sm font-medium">Your itinerary</h2>
          <p className="mt-0.5 text-xs text-neutral-500">
            Enter the flights as they appear on your booking. Arrival times fill in
            automatically.
          </p>
        </div>
        <label className="block">
          <span className="text-[10px] uppercase tracking-wide text-neutral-400">Travel date</span>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={`${ctl} mt-1 w-[165px]`}
          />
        </label>
      </div>

      <div className="mt-4 space-y-3">
        {rows.map((row, i) => {
          const carriers = OPT.carriers.filter((c) =>
            (OPT.carriersByAirport[row.origin] ?? []).includes(c.code),
          );
          return (
            <div key={i} className="rounded-lg border border-neutral-200 p-3 dark:border-neutral-800">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[10px] font-medium uppercase tracking-wide text-neutral-400">
                  Flight {i + 1}
                </span>
                {rows.length > 1 && (
                  <button
                    onClick={() => removeLeg(i)}
                    className="text-xs text-neutral-400 hover:text-[#d03b3b]"
                  >
                    remove
                  </button>
                )}
              </div>

              {/* Flex-wrap with real minimum widths, so nothing gets crushed on a
                  narrow screen — a rigid grid squeezed the airline and airport
                  selects down to unreadable slivers. */}
              <div className="flex flex-wrap gap-2">
                <Cell label="Airline" className="min-w-[170px] flex-[2]">
                  <select value={row.carrier} onChange={(e) => update(i, { carrier: e.target.value })} className={ctl}>
                    {(carriers.length ? carriers : OPT.carriers).map((c) => (
                      <option key={c.code} value={c.code}>{c.name}</option>
                    ))}
                  </select>
                </Cell>

                <Cell label="From" className="min-w-[175px] flex-[2]">
                  <AirportCombobox
                    value={row.origin}
                    onChange={(code) => update(i, { origin: code })}
                    /* Locked on later legs: a connection has to start where the
                       previous flight landed. */
                    disabled={i > 0}
                  />
                </Cell>

                <Cell label="To" className="min-w-[175px] flex-[2]">
                  <AirportCombobox
                    value={row.dest}
                    onChange={(code) => update(i, { dest: code })}
                  />
                </Cell>

                <Cell label="Departs" className="min-w-[145px] flex-1">
                  <input type="time" value={row.dep} onChange={(e) => update(i, { dep: e.target.value })} className={ctl} />
                </Cell>

                <Cell
                  label={row.arrAuto && row.arr ? "Arrives (auto)" : "Arrives"}
                  className="min-w-[145px] flex-1"
                >
                  <input
                    type="time"
                    value={row.arr}
                    onChange={(e) => update(i, { arr: e.target.value, arrAuto: false })}
                    className={`${ctl} ${row.arrAuto && row.arr ? "text-neutral-500" : ""}`}
                  />
                </Cell>
              </div>

              {row.arrAuto && row.arr && ROUTES[`${row.origin}|${row.dest}`] && (
                <p className="mt-1.5 text-[10px] text-neutral-400">
                  Typical <Route from={row.origin} to={row.dest} /> schedule
                  {toMin(row.arr)! < toMin(row.dep)! && " · arrives next day"} · edit if yours differs
                </p>
              )}
              {row.origin && row.dest && !ROUTES[`${row.origin}|${row.dest}`] && (
                <p className="mt-1.5 text-[10px] text-neutral-400">
                  No schedule history for <Route from={row.origin} to={row.dest} /> — enter the arrival time yourself.
                </p>
              )}
            </div>
          );
        })}
      </div>

      <button
        onClick={addLeg}
        className="mt-2 text-xs text-neutral-400 underline hover:text-neutral-700 dark:hover:text-neutral-200"
      >
        + add another flight
      </button>

      {error && <p className="mt-4 text-sm text-[#d03b3b]">{error}</p>}
      {loading && !data && <p className="mt-4 text-sm text-neutral-400">Scoring…</p>}

      {data && !error && (
        <div className={`mt-5 border-t border-neutral-200 pt-4 dark:border-neutral-800 ${loading ? "opacity-50" : ""}`}>
          {data.connections.length === 0 ? (
            <p className="text-sm text-neutral-500">
              Nonstop — nothing to miss. It&apos;s cancelled outright{" "}
              {(data.pDisruption * 100).toFixed(1)}% of the time.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-2xl font-semibold tabular-nums" style={{ color: verdict?.tone }}>
                  {(data.pDisruption * 100).toFixed(0)}%
                  <span className="ml-2 text-sm font-normal text-neutral-500">
                    chance this trip breaks
                  </span>
                </p>
                {verdict && (
                  <span
                    className="rounded-full border px-2.5 py-1 text-xs font-medium"
                    style={{ borderColor: verdict.tone, color: verdict.tone }}
                  >
                    {verdict.text}
                  </span>
                )}
              </div>

              {data.season && (
                <p className="mt-1 text-[11px] text-neutral-400">
                  Using {SEASON_LABEL[data.season]} history for this date.
                </p>
              )}

              <div className="mt-4 space-y-5">
                {data.connections.map((c, i) => {
                  const inbound = data.legs[i];
                  const outbound = data.legs[i + 1];
                  return (
                    <div key={i}>
                      <p className="text-sm leading-relaxed">
                        Your{" "}
                        <Route from={inbound.origin} to={inbound.dest} className="font-medium" />{" "}
                        flight arrives late enough to miss the{" "}
                        <Route from={outbound.origin} to={outbound.dest} className="font-medium" />{" "}
                        connection{" "}
                        <span className="font-semibold" style={{ color: verdict?.tone }}>
                          {(c.pMisconnect * 100).toFixed(0)}% of the time
                        </span>
                        .
                      </p>
                      <p className="mt-1 text-xs text-neutral-500">
                        {c.connectionMinutes} min at {c.airport}, minus a{" "}
                        <span className="inline-flex items-baseline gap-1">
                          <input
                            type="number"
                            min={10}
                            max={180}
                            step={5}
                            value={mctOverrides[i] ?? c.mct}
                            onChange={(e) =>
                              setMctOverrides((prev) => ({ ...prev, [i]: Number(e.target.value) }))
                            }
                            className="w-14 rounded border border-neutral-300 bg-[var(--surface)] px-1 py-0.5 text-center text-xs tabular-nums dark:border-neutral-700"
                          />
                          min
                        </span>{" "}
                        minimum connection ={" "}
                        <span className="font-medium">{c.slack} min of real slack</span>
                        {c.slack <= 0 && " — below the minimum, airlines won't sell it"}.
                        {c.pInboundCancelled > 0.005 &&
                          ` A further ${(c.pInboundCancelled * 100).toFixed(1)}% of these flights are cancelled outright.`}
                      </p>

                      {/* MCT is the softest input in the whole model, so say so rather
                          than let a hand-entered constant look like a measurement. */}
                      <p className="mt-1 text-[10px] leading-relaxed text-neutral-400">
                        {mctOverrides[i] !== undefined ? (
                          <>
                            Using your {mctOverrides[i]} min.{" "}
                            <button
                              onClick={() =>
                                setMctOverrides((prev) => {
                                  const next = { ...prev };
                                  delete next[i];
                                  return next;
                                })
                              }
                              className="underline hover:text-neutral-600 dark:hover:text-neutral-300"
                            >
                              reset
                            </button>
                          </>
                        ) : (
                          <>
                            Estimated, not sourced — real minimums vary by airline and terminal,
                            and aren&apos;t in any public dataset. Edit it if you know yours.
                          </>
                        )}
                      </p>

                      <RiskBreakdown connection={c} inbound={inbound} outbound={outbound} />

                      {data.distributions[i] && (
                        <div className="mt-3">
                          <p className="mb-1 text-[10px] font-medium uppercase tracking-widest text-neutral-400">
                            Every {inbound.carrier} <Route from={inbound.origin} to={inbound.dest} /> flight at this hour
                          </p>
                          <DelayHistogram
                            buckets={data.distributions[i]!}
                            slackMinutes={c.slack}
                            pMisconnect={c.pMisconnect}
                          />
                        </div>
                      )}

                      <p className="mt-1 text-[10px] text-neutral-400">
                        {c.samples.toLocaleString()} historical {inbound.carrier} flights out of{" "}
                        {inbound.origin}
                        {c.basis === "seasonal" && " at this hour and time of year"}
                        {c.basis === "cell" && " at this hour"}
                        {c.basis === "airportCarrier" && " (all hours)"}
                        {c.basis === "airport" && " — airport average, too few exact matches"}

                      </p>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}

const ctl =
  "w-full rounded-lg border border-neutral-200 bg-[var(--surface)] px-2.5 py-2 text-sm outline-none focus:border-neutral-900 dark:border-neutral-800 dark:focus:border-white";

function Cell({
  label,
  className = "",
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-[10px] uppercase tracking-wide text-neutral-400">{label}</span>
      {children}
    </label>
  );
}
