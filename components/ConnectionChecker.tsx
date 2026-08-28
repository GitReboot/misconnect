"use client";

import { useEffect, useMemo, useState } from "react";
import options from "@/data/options.json";
import { DelayHistogram, type Bucket } from "./DelayHistogram";
import type { ConnectionRisk, Season } from "@/lib/types";

interface Options {
  airports: { code: string; city: string; state: string; mct: number; mctApprox: boolean }[];
  carriers: { code: string; name: string }[];
  carriersByAirport: Record<string, string[]>;
  hoursByAirportCarrier: Record<string, number[]>;
}
const OPT = options as Options;

interface Result {
  risk: ConnectionRisk;
  buckets: Bucket[] | null;
  pDisruption: number;
}

const clockLabel = (h: number) => `${String(h).padStart(2, "0")}:00`;

/**
 * Everything that determines misconnect risk is here: which airport the inbound
 * leg leaves, on which airline, at what hour, where you connect, and how long
 * you have. Fares and flight numbers don't affect it, so we don't ask for them.
 *
 * Dropdowns are driven off the aggregate, so every combination on offer has data
 * behind it — there are no dead ends to explain.
 */
export function ConnectionChecker({ season }: { season: Season }) {
  const [origin, setOrigin] = useState("DCA");
  const [carrier, setCarrier] = useState("UA");
  const [hour, setHour] = useState(17);
  const [via, setVia] = useState("ORD");
  const [minutes, setMinutes] = useState(50);
  const [result, setResult] = useState<Result | null>(null);
  const [nl, setNl] = useState("");
  const [parsing, setParsing] = useState(false);
  const [parseNote, setParseNote] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const carriers = useMemo(() => {
    const codes = new Set(OPT.carriersByAirport[origin] ?? []);
    return OPT.carriers.filter((c) => codes.has(c.code));
  }, [origin]);

  const hours = useMemo(
    () => OPT.hoursByAirportCarrier[`${origin}|${carrier}`] ?? [],
    [origin, carrier],
  );

  // Keep the selection valid as narrower options appear.
  useEffect(() => {
    if (carriers.length && !carriers.some((c) => c.code === carrier)) {
      setCarrier(carriers[0].code);
    }
  }, [carriers, carrier]);

  useEffect(() => {
    if (hours.length && !hours.includes(hour)) {
      setHour(hours.reduce((a, b) => (Math.abs(b - hour) < Math.abs(a - hour) ? b : a), hours[0]));
    }
  }, [hours, hour]);

  useEffect(() => {
    if (!origin || !carrier || !via || hours.length === 0) return;
    const t = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/connection", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            origin,
            carrier,
            hour,
            connectionAirport: via,
            connectionMinutes: minutes,
            season,
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Couldn't score that connection.");
        setResult(json);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong.");
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => clearTimeout(t);
  }, [origin, carrier, hour, via, minutes, season, hours.length]);

  /** Natural language just fills the dropdowns — it never bypasses them, so
   *  anything the model misreads stays visible and correctable. */
  async function parseSentence() {
    if (!nl.trim()) return;
    setParsing(true);
    setParseNote(null);
    try {
      const res = await fetch("/api/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: nl }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "Couldn't read that.");
      if (d.origin) setOrigin(d.origin);
      if (d.carrier) setCarrier(d.carrier);
      if (typeof d.hour === "number") setHour(d.hour);
      if (d.connectionAirport) setVia(d.connectionAirport);
      if (typeof d.connectionMinutes === "number") setMinutes(d.connectionMinutes);
      setParseNote(
        d.unresolved?.length
          ? `Filled what I could — set ${d.unresolved.join(", ")} yourself.`
          : "Filled in below — adjust anything that looks wrong.",
      );
    } catch (err) {
      setParseNote(err instanceof Error ? err.message : "Couldn't read that.");
    } finally {
      setParsing(false);
    }
  }

  const risk = result?.risk;
  const verdict =
    !risk || risk.basis === "none"
      ? null
      : risk.pMisconnect >= 0.35
        ? { text: "Don't book this", tone: "#d03b3b" }
        : risk.pMisconnect >= 0.15
          ? { text: "Tight — have a backup", tone: "#ec835a" }
          : { text: "Comfortable", tone: "#0ca30c" };

  return (
    <section className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
      <h2 className="text-sm font-medium">Check your own connection</h2>
      <p className="mt-0.5 text-xs text-neutral-500">
        Flight search won&apos;t tell you this. Every option below has real data behind it.
      </p>

      <div className="mt-3 flex gap-2">
        <input
          value={nl}
          onChange={(e) => setNl(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && void parseSentence()}
          placeholder="or just describe it — “United from DC, 50 min in Chicago”"
          className="flex-1 rounded-lg border border-neutral-200 bg-[var(--surface)] px-3 py-2 text-sm outline-none focus:border-neutral-900 dark:border-neutral-800 dark:focus:border-white"
        />
        <button
          onClick={() => void parseSentence()}
          disabled={parsing || !nl.trim()}
          className="shrink-0 rounded-lg border border-neutral-200 px-3 py-2 text-sm transition hover:border-neutral-400 disabled:opacity-40 dark:border-neutral-700"
        >
          {parsing ? "Reading…" : "Fill"}
        </button>
      </div>
      {parseNote && <p className="mt-1.5 text-xs text-neutral-500">{parseNote}</p>}

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Inbound from">
          <select value={origin} onChange={(e) => setOrigin(e.target.value)} className={selectCls}>
            {OPT.airports.map((a) => (
              <option key={a.code} value={a.code}>
                {a.code} — {a.city}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Airline">
          <select value={carrier} onChange={(e) => setCarrier(e.target.value)} className={selectCls}>
            {carriers.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Departs">
          <select
            value={hour}
            onChange={(e) => setHour(Number(e.target.value))}
            className={selectCls}
          >
            {hours.map((h) => (
              <option key={h} value={h}>
                {clockLabel(h)}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Connecting at">
          <select value={via} onChange={(e) => setVia(e.target.value)} className={selectCls}>
            {OPT.airports.map((a) => (
              <option key={a.code} value={a.code}>
                {a.code} — {a.city}
              </option>
            ))}
          </select>
        </Field>

        <Field label={`You have ${minutes} min`}>
          <input
            type="range"
            min={20}
            max={240}
            step={5}
            value={minutes}
            onChange={(e) => setMinutes(Number(e.target.value))}
            className="mt-2 w-full accent-neutral-900 dark:accent-white"
          />
        </Field>
      </div>

      {error && <p className="mt-4 text-sm text-[#d03b3b]">{error}</p>}

      {risk && !error && (
        <div className={`mt-4 transition-opacity ${loading ? "opacity-50" : ""}`}>
          {risk.basis === "none" ? (
            <p className="text-sm text-neutral-500">
              Not enough history for {carrier} out of {origin} at {clockLabel(hour)} — try another
              hour or airline.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-2xl font-semibold tabular-nums" style={{ color: verdict?.tone }}>
                  {(risk.pMisconnect * 100).toFixed(0)}%
                  <span className="ml-2 text-sm font-normal text-neutral-500">
                    chance you miss it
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

              <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300">
                {minutes} min at {via}, minus its {risk.mct} min minimum connection
                {risk.mctApprox && "*"} ={" "}
                <span className="font-medium">{risk.slack} min of real slack</span>.
                {risk.slack <= 0 && " That's below the legal minimum — airlines won't even sell it."}
              </p>

              {result?.buckets && (
                <div className="mt-3">
                  <DelayHistogram
                    buckets={result.buckets}
                    slackMinutes={risk.slack}
                    pMisconnect={risk.pMisconnect}
                  />
                </div>
              )}

              <p className="mt-2 text-[10px] text-neutral-400">
                {risk.samples.toLocaleString()} historical flights
                {risk.basis === "seasonal" && " · same airport, airline, hour and season"}
                {risk.basis === "cell" && " · same airport, airline and hour"}
                {risk.basis === "airportCarrier" && " · same airport and airline"}
                {risk.basis === "airport" && " · airport average"}
                {risk.mctApprox && " · *connection minimum is approximate"}
              </p>
            </>
          )}
        </div>
      )}
    </section>
  );
}

const selectCls =
  "mt-1 w-full rounded-lg border border-neutral-200 bg-[var(--surface)] px-2 py-1.5 text-sm outline-none focus:border-neutral-900 dark:border-neutral-800 dark:focus:border-white";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-[10px] uppercase tracking-wide text-neutral-400">{label}</span>
      {children}
    </label>
  );
}
