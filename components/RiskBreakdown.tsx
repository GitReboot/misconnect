"use client";

import { Route } from "./Route";
import type { ConnectionRisk, Leg } from "@/lib/types";

const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

function Bar({ value, tone }: { value: number; tone: string }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
      <div
        className="h-full rounded-full"
        style={{ width: `${Math.min(100, value * 100)}%`, background: tone }}
      />
    </div>
  );
}

function Line({
  label,
  value,
  tone = "#d03b3b",
  note,
}: {
  label: React.ReactNode;
  value: number;
  tone?: string;
  note?: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-1">
      <span className="text-sm text-neutral-600 dark:text-neutral-300">{label}</span>
      <span className="text-sm font-medium tabular-nums" style={{ color: tone }}>
        {pct(value)}
      </span>
      <div className="col-span-2">
        <Bar value={value} tone={tone} />
        {note && <p className="mt-1 text-[11px] text-neutral-400">{note}</p>}
      </div>
    </div>
  );
}

/**
 * Shows the working. The headline number is a combination of three independent
 * failure modes plus a correction, and a single percentage hides all of it —
 * which makes the tool look like arithmetic anyone could do in their head.
 */
export function RiskBreakdown({
  connection,
  inbound,
  outbound,
}: {
  connection: ConnectionRisk;
  inbound: Leg;
  outbound: Leg;
}) {
  const c = connection;
  const b = c.breakdown;
  const inLabel = <Route from={inbound.origin} to={inbound.dest} />;
  const outLabel = <Route from={outbound.origin} to={outbound.dest} />;

  return (
    <div className="mt-3 space-y-4 rounded-lg border border-neutral-200 p-3 dark:border-neutral-800">
      <div>
        <p className="text-[10px] font-medium uppercase tracking-widest text-neutral-400">
          Three ways this connection fails
        </p>
        <div className="mt-2 space-y-3">
          <Line
            label="You land too late to make it"
            value={c.pMisconnect}
            note={<>{inLabel} arrives late enough to burn all {c.slack} min of slack.</>}
          />
          <Line
            label={<>Your {inLabel} flight never operates</>}
            value={c.pInboundCancelled}
            tone="#ec835a"
            note="Cancelled or diverted before you even get to the connection."
          />
          <Line
            label={<>Your {outLabel} flight never operates</>}
            value={c.pOutboundCancelled}
            tone="#ec835a"
            note="Cancelled outright — strands you however well the first leg goes."
          />
        </div>
      </div>

      <div className="border-t border-neutral-200 pt-3 dark:border-neutral-800">
        <p className="text-[10px] font-medium uppercase tracking-widest text-neutral-400">
          How late does {inLabel} actually run?
        </p>
        <div className="mt-2 grid grid-cols-3 gap-3 text-center">
          {[
            ["15+ min late", b.inboundLate15],
            ["30+ min late", b.inboundLate30],
            ["1+ hour late", b.inboundLate60],
          ].map(([label, v]) => (
            <div key={label as string}>
              <p className="text-lg font-semibold tabular-nums">{pct(v as number)}</p>
              <p className="text-[10px] text-neutral-400">{label as string}</p>
            </div>
          ))}
        </div>
      </div>

      {/* The part no mental arithmetic gets you: the connecting flight's own
          lateness is time handed back. */}
      {b.outboundSamples > 0 && (
        <div className="border-t border-neutral-200 pt-3 dark:border-neutral-800">
          <p className="text-[10px] font-medium uppercase tracking-widest text-neutral-400">
            Your connecting flight is often late too
          </p>
          <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
            <span className="font-medium">{outLabel}</span> departs 15+ minutes late{" "}
            <span className="font-medium">{pct(b.outboundLate15)}</span> of the time — that
            lateness is connection time handed back to you, and it&apos;s counted above.
          </p>
          <p className="mt-1.5 text-[10px] text-neutral-400">
            Based on {b.outboundSamples.toLocaleString()} historical {outbound.carrier} departures
            from {c.airport} at this hour.
          </p>
        </div>
      )}
    </div>
  );
}
