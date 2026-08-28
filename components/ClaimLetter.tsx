"use client";

import { useState } from "react";
import rightsData from "@/data/rights.json";

interface Entitlement {
  trigger: string;
  entitlement: string;
  citation: string;
}
interface Jurisdiction {
  id: string;
  label: string;
  entitlements: Entitlement[];
}
const JURISDICTIONS = (rightsData as { jurisdictions: Jurisdiction[] }).jurisdictions;

/**
 * The one place a language model belongs in this app: writing prose.
 *
 * It is handed the entitlement text and citation from the curated table and told
 * to use only those. It decides wording, not law — so it can't invent a
 * compensation figure, which is exactly what it does if asked what you're owed.
 */
export function ClaimLetter() {
  const [jurisdiction, setJurisdiction] = useState("eu");
  const [entitlementIndex, setEntitlementIndex] = useState(0);
  const [form, setForm] = useState({
    name: "",
    airline: "",
    flightNumber: "",
    date: "",
    route: "",
    bookingRef: "",
    whatHappened: "",
  });
  const [letter, setLetter] = useState<{ subject: string; body: string; citation: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const current = JURISDICTIONS.find((j) => j.id === jurisdiction);
  const entitlements = current?.entitlements ?? [];
  const chosen = entitlements[entitlementIndex];

  async function draft() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jurisdiction, entitlementIndex, ...form }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "Couldn't draft the letter.");
      setLetter(d);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  async function copy() {
    if (!letter) return;
    await navigator.clipboard.writeText(`Subject: ${letter.subject}\n\n${letter.body}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <section className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
      <h2 className="text-sm font-medium">Draft the claim</h2>
      <p className="mt-0.5 text-xs text-neutral-500">
        Written against the citation you pick — the model chooses the words, not the law.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-[10px] uppercase tracking-wide text-neutral-400">Rules that apply</span>
          <select
            value={jurisdiction}
            onChange={(e) => {
              setJurisdiction(e.target.value);
              setEntitlementIndex(0);
            }}
            className={inputCls}
          >
            {JURISDICTIONS.map((j) => (
              <option key={j.id} value={j.id}>
                {j.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="text-[10px] uppercase tracking-wide text-neutral-400">What happened</span>
          <select
            value={entitlementIndex}
            onChange={(e) => setEntitlementIndex(Number(e.target.value))}
            className={inputCls}
          >
            {entitlements.map((e, i) => (
              <option key={i} value={i}>
                {e.trigger}
              </option>
            ))}
          </select>
        </label>
      </div>

      {chosen && (
        <p className="mt-2 rounded-lg bg-neutral-50 p-2.5 text-xs leading-relaxed text-neutral-600 dark:bg-neutral-900/40 dark:text-neutral-300">
          <span className="font-medium">Your basis:</span> {chosen.entitlement}
          <span className="mt-1 block text-[10px] text-neutral-400">{chosen.citation}</span>
        </p>
      )}

      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {(
          [
            ["name", "Your name"],
            ["airline", "Airline"],
            ["flightNumber", "Flight no."],
            ["date", "Date"],
            ["route", "Route"],
            ["bookingRef", "Booking ref"],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="block">
            <span className="text-[10px] uppercase tracking-wide text-neutral-400">{label}</span>
            <input
              value={form[key]}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              className={inputCls}
            />
          </label>
        ))}
      </div>

      <label className="mt-2 block">
        <span className="text-[10px] uppercase tracking-wide text-neutral-400">
          What actually happened
        </span>
        <textarea
          rows={2}
          value={form.whatHappened}
          onChange={(e) => setForm({ ...form, whatHappened: e.target.value })}
          placeholder="Inbound landed 90 minutes late, missed the connection, rebooked onto the next morning."
          className={`${inputCls} resize-y`}
        />
      </label>

      <button
        onClick={() => void draft()}
        disabled={loading}
        className="mt-3 w-full rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-neutral-700 disabled:opacity-40 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
      >
        {loading ? "Drafting…" : "Draft the letter"}
      </button>

      {error && <p className="mt-3 text-sm text-[#d03b3b]">{error}</p>}

      {letter && (
        <div className="mt-4 rounded-lg border border-neutral-200 p-3 dark:border-neutral-800">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm font-medium">{letter.subject}</p>
            <button
              onClick={() => void copy()}
              className="shrink-0 rounded border border-neutral-200 px-2 py-0.5 text-[11px] text-neutral-500 hover:border-neutral-400 dark:border-neutral-700"
            >
              {copied ? "copied" : "copy"}
            </button>
          </div>
          <pre className="mt-2 whitespace-pre-wrap font-sans text-sm leading-relaxed text-neutral-700 dark:text-neutral-200">
            {letter.body}
          </pre>
          <p className="mt-2 text-[10px] text-neutral-400">Cites {letter.citation}</p>
        </div>
      )}
    </section>
  );
}

const inputCls =
  "mt-1 w-full rounded-lg border border-neutral-200 bg-[var(--surface)] px-2.5 py-1.5 text-sm outline-none focus:border-neutral-900 dark:border-neutral-800 dark:focus:border-white";
