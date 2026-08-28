"use client";

import { useState } from "react";
import rightsData from "@/data/rights.json";

interface Entitlement {
  trigger: string;
  entitlement: string;
  citation: string;
  sourceUrl: string;
  emphasis?: boolean;
}
interface Pending {
  what: string;
  status: string;
  sourceUrl: string;
}
interface Jurisdiction {
  id: string;
  label: string;
  appliesWhen: string;
  status: string;
  entitlements: Entitlement[];
  pending: Pending[];
}

const RIGHTS = rightsData as { verifiedOn: string; jurisdictions: Jurisdiction[] };

/**
 * Reads only from data/rights.json — a hand-curated table with a citation on
 * every line. Nothing here is model-generated.
 *
 * This is deliberate. Ask a language model what you're owed for a delayed US
 * flight and it will quote the $200-$775 compensation tiers with total
 * confidence; those came from a rulemaking the DOT withdrew, and they have never
 * been law. Telling someone they're owed $525 when they're owed nothing is the
 * single most damaging thing this app could do, so the model is not in this path
 * at all.
 *
 * The pending/in-force split matters for the same reason: EU261's reform passed
 * in July 2026 but doesn't take effect until late 2027, and presenting it as
 * current law would be wrong in the other direction.
 */
export function RightsPanel() {
  const [open, setOpen] = useState("us");

  return (
    <section className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-medium">If it does go wrong, what are you owed?</h2>
        <span className="shrink-0 text-[10px] text-neutral-400">
          verified {RIGHTS.verifiedOn}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {RIGHTS.jurisdictions.map((j) => (
          <button
            key={j.id}
            onClick={() => setOpen(j.id)}
            className={`rounded-lg border px-2.5 py-1.5 text-xs transition ${
              open === j.id
                ? "border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-900"
                : "border-neutral-200 text-neutral-500 hover:border-neutral-400 dark:border-neutral-700"
            }`}
          >
            {j.label}
          </button>
        ))}
      </div>

      {RIGHTS.jurisdictions
        .filter((j) => j.id === open)
        .map((j) => (
          <div key={j.id} className="mt-4">
            <p className="text-xs text-neutral-500">{j.appliesWhen}</p>

            <div className="mt-3 space-y-3">
              {j.entitlements.map((e, i) => (
                <div
                  key={i}
                  className={`rounded-lg border p-3 ${
                    e.emphasis
                      ? "border-[#d03b3b]/40 bg-[#d03b3b]/5"
                      : "border-neutral-200 dark:border-neutral-800"
                  }`}
                >
                  <p className="text-xs font-medium text-neutral-500">{e.trigger}</p>
                  <p className="mt-1.5 text-sm leading-relaxed">{e.entitlement}</p>
                  <a
                    href={e.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-block text-[10px] text-neutral-400 underline decoration-dotted underline-offset-2 hover:text-neutral-600 dark:hover:text-neutral-300"
                  >
                    {e.citation}
                  </a>
                </div>
              ))}
            </div>

            {j.pending.length > 0 && (
              <div className="mt-3 rounded-lg border border-dashed border-neutral-300 p-3 dark:border-neutral-700">
                <p className="text-[10px] font-medium uppercase tracking-wide text-neutral-400">
                  Changing, but not yet
                </p>
                {j.pending.map((p, i) => (
                  <div key={i} className="mt-1.5">
                    <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
                      {p.what}
                    </p>
                    <p className="mt-1 text-xs font-medium">{p.status}</p>
                    <a
                      href={p.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-block text-[10px] text-neutral-400 underline decoration-dotted underline-offset-2"
                    >
                      source
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}

      <p className="mt-4 text-[10px] leading-relaxed text-neutral-400">
        General information, not legal advice — follow the linked source before you rely on it.
      </p>
    </section>
  );
}
