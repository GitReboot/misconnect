"use client";

import {
  Bar,
  BarChart,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface Bucket {
  label: string;
  share: number;
  late: boolean;
}

/**
 * Arrival-delay distribution for the inbound leg, with the connection's slack
 * marked. Two states, not eight categories: bars left of the marker are flights
 * you'd still make, bars at or right of it are flights that miss the connection.
 *
 * Palette validated with the dataviz validator against both surfaces — blue
 * #2a78d6 / #3987e5 vs status-critical #d03b3b, CVD ΔE 23.8 (light) and 25.7
 * (dark) against a target of >= 8. Identity is never carried by colour alone:
 * there's a legend, a direct label on the missed share, and a marked axis.
 */
export function DelayHistogram({
  buckets,
  slackMinutes,
  pMisconnect,
}: {
  buckets: Bucket[];
  slackMinutes: number;
  pMisconnect: number;
}) {
  // Bin i covers up to edges[i]; the first bar whose lower bound clears the
  // slack is where the connection starts breaking.
  const edges = [-30, -15, 0, 15, 30, 45, 60, 75, 90, 120, 150, 180];
  const firstLate = buckets.findIndex((_, i) => {
    const lower = i === 0 ? Number.NEGATIVE_INFINITY : edges[i - 1];
    return lower >= slackMinutes;
  });

  const data = buckets.map((b, i) => ({
    ...b,
    pct: b.share * 100,
    missed: firstLate >= 0 && i >= firstLate,
  }));

  return (
    <figure className="viz-root m-0">
      <style>{`
        .viz-root {
          --series-made:  #2a78d6;
          --series-missed:#d03b3b;
          --grid:         #e6e5e1;
          --ink-muted:    #78766f;
          --tip-bg:       #ffffff;
          --tip-fg:       #171717;
        }
        @media (prefers-color-scheme: dark) {
          .viz-root {
            --series-made:  #3987e5;
            --series-missed:#d03b3b;
            --grid:         #34332f;
            --ink-muted:    #9a978d;
            --tip-bg:       #1c1c1b;
            --tip-fg:       #ededed;
          }
        }
        /* Recharts writes inline styles on the tooltip wrapper; these win. */
        .viz-root .recharts-tooltip-wrapper { outline: none; }
      `}</style>

      <figcaption className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-neutral-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-[1px]" style={{ background: "var(--series-made)" }} />
          Makes the connection
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-[1px]" style={{ background: "var(--series-missed)" }} />
          Misses it — {(pMisconnect * 100).toFixed(0)}% of flights
        </span>
      </figcaption>

      <div className="h-40 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 20, right: 8, bottom: 0, left: -28 }} barCategoryGap={2}>
            <XAxis
              dataKey="label"
              tick={{ fontSize: 10, fill: "var(--ink-muted)" }}
              axisLine={{ stroke: "var(--grid)" }}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={8}
            />
            <YAxis
              tick={{ fontSize: 10, fill: "var(--ink-muted)" }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => `${v}%`}
              width={44}
            />
            <Tooltip
              cursor={{ fill: "var(--grid)", opacity: 0.35 }}
              /* Without explicit background/colour the tooltip falls back to
                 Recharts' light defaults and glares on a dark page. */
              contentStyle={{
                fontSize: 12,
                borderRadius: 8,
                border: "1px solid var(--grid)",
                padding: "6px 10px",
                backgroundColor: "var(--tip-bg)",
                color: "var(--tip-fg)",
                boxShadow: "0 4px 12px rgb(0 0 0 / 0.12)",
              }}
              itemStyle={{ color: "var(--tip-fg)", padding: 0 }}
              labelStyle={{ color: "var(--ink-muted)", marginBottom: 2, fontSize: 11 }}
              formatter={(value, _name, item) => {
                const pct = typeof value === "number" ? value : Number(value ?? 0);
                const missed = Boolean((item?.payload as { missed?: boolean } | undefined)?.missed);
                return [
                  `${pct.toFixed(1)}% of flights`,
                  missed ? "Would miss the connection" : "Would make it",
                ] as [string, string];
              }}
              labelFormatter={(l) => `arrives ${l} min vs schedule`}
            />
            {firstLate > 0 && (
              <ReferenceLine
                x={data[firstLate]?.label}
                stroke="var(--series-missed)"
                strokeDasharray="3 3"
                strokeWidth={1.5}
                /* Rendered into the top margin rather than inside the plot: an
                   inside position lands the text on whichever bar happens to be
                   next to the marker. The anchor flips near the edges so the
                   label never runs outside the chart. */
                label={({ viewBox }) => {
                  const { x = 0, y = 0 } = (viewBox ?? {}) as { x?: number; y?: number };
                  const nearRight = firstLate > data.length - 4;
                  const nearLeft = firstLate < 3;
                  return (
                    <text
                      x={x + (nearRight ? -6 : nearLeft ? 6 : 0)}
                      y={y - 7}
                      textAnchor={nearRight ? "end" : nearLeft ? "start" : "middle"}
                      fontSize={10}
                      fill="var(--series-missed)"
                    >
                      {slackMinutes}m slack
                    </text>
                  );
                }}
              />
            )}
            {/* 4px rounded data-ends, anchored to the baseline. */}
            <Bar dataKey="pct" radius={[4, 4, 0, 0]} isAnimationActive={false}>
              {data.map((d, i) => (
                <Cell
                  key={i}
                  fill={d.missed ? "var(--series-missed)" : "var(--series-made)"}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <p className="mt-1 text-center text-[10px] text-neutral-400">
        arrival delay vs schedule (minutes) · negative = early
      </p>
    </figure>
  );
}
