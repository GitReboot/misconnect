"use client";

import { useState } from "react";
import { ItineraryForm } from "@/components/ItineraryForm";
import { RightsPanel } from "@/components/RightsPanel";
import { ClaimLetter } from "@/components/ClaimLetter";
import { FareComparison } from "@/components/FareComparison";

export default function Home() {
  const [showExample, setShowExample] = useState(false);
  const [showClaim, setShowClaim] = useState(false);

  return (
    <main className="mx-auto min-h-screen w-full max-w-3xl px-5 py-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Will you make your connection?</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Enter your itinerary. We&apos;ll tell you how often that first flight arrives late
          enough to make you miss the next one — from 24 million real US flights.
        </p>
      </header>

      {/* The point of the app. Everything below is secondary and starts collapsed. */}
      <div className="mt-6">
        <ItineraryForm />
      </div>

      <div className="mt-8 space-y-3">
        <RightsPanel />

        <button
          onClick={() => setShowClaim((v) => !v)}
          className="w-full rounded-xl border border-neutral-200 px-4 py-3 text-left text-sm transition hover:border-neutral-400 dark:border-neutral-800"
        >
          <span className="font-medium">Draft a claim letter</span>
          <span className="ml-2 text-neutral-400">
            {showClaim ? "hide" : "if it already went wrong"}
          </span>
        </button>
        {showClaim && <ClaimLetter />}
      </div>

      <div className="mt-8">
        <button
          onClick={() => setShowExample((v) => !v)}
          className="w-full rounded-xl border border-neutral-200 px-4 py-3 text-left text-sm transition hover:border-neutral-400 dark:border-neutral-800"
        >
          <span className="font-medium">What is this risk worth in dollars?</span>
          <span className="ml-2 text-neutral-400">
            {showExample ? "hide" : "worked example — DCA to Denver"}
          </span>
        </button>
        {showExample && (
          <div className="mt-3">
            <FareComparison />
          </div>
        )}
      </div>

      <footer className="mt-10 border-t border-neutral-200 pt-4 text-[11px] leading-relaxed text-neutral-400 dark:border-neutral-800">
        Risk from US DOT Bureau of Transportation Statistics on-time performance,
        Jan 2023 – Jun 2026. Connections are treated as independent, so on a weather
        day the real risk is <em>higher</em> than shown — this is a floor, not a ceiling.
        Minimum connection times are approximate outside the major hubs.
      </footer>
    </main>
  );
}
