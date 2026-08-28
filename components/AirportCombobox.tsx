"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import options from "@/data/options.json";

interface Airport {
  code: string;
  city: string;
  state: string;
}
const AIRPORTS = (options as { airports: Airport[] }).airports;

const MAX_RESULTS = 8;

/**
 * Type-to-filter airport picker. A 339-option <select> is unusable on a phone,
 * and a native <datalist> can't be styled to match or navigated predictably
 * across browsers, so this is a custom combobox.
 *
 * The list is pre-sorted by traffic, so with an empty query the busiest airports
 * surface first — which is what someone typing "D" usually wants.
 */
export function AirportCombobox({
  value,
  onChange,
  disabled,
  placeholder = "Code or city",
}: {
  value: string;
  onChange: (code: string) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const listId = useId();

  const selected = useMemo(() => AIRPORTS.find((a) => a.code === value), [value]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return AIRPORTS.slice(0, MAX_RESULTS);
    // Code prefix first — typing "DEN" should put Denver above "Denver-adjacent"
    // city matches — then city, then anything containing the string.
    const rank = (a: Airport) => {
      const code = a.code.toLowerCase();
      const city = a.city.toLowerCase();
      if (code === q) return 0;
      if (code.startsWith(q)) return 1;
      if (city.startsWith(q)) return 2;
      if (city.includes(q)) return 3;
      return 4;
    };
    return AIRPORTS.map((a) => ({ a, r: rank(a) }))
      .filter((x) => x.r < 4)
      .sort((x, y) => x.r - y.r)
      .slice(0, MAX_RESULTS)
      .map((x) => x.a);
  }, [query]);

  /**
   * Abandoning the field commits the highlighted match rather than discarding
   * what was typed. Typing "denver" and clicking away should select Denver — the
   * top match is visible the whole time, so committing it is predictable, and
   * silently reverting loses work the user may not notice.
   *
   * Only a query with no match at all reverts.
   */
  const commitRef = useRef<() => void>(() => {});
  commitRef.current = () => {
    if (!open) return;
    if (query.trim() && matches[active]) {
      onChange(matches[active].code);
    }
    setQuery("");
    setOpen(false);
  };

  // Close when focus leaves the whole control, not just the input — otherwise
  // clicking an option blurs the input and dismisses the list first.
  useEffect(() => {
    function onDocDown(e: MouseEvent) {
      if (wrap.current && !wrap.current.contains(e.target as Node)) commitRef.current();
    }
    document.addEventListener("mousedown", onDocDown);
    return () => document.removeEventListener("mousedown", onDocDown);
  }, []);

  useEffect(() => setActive(0), [query]);

  function choose(a: Airport) {
    onChange(a.code);
    setQuery("");
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return setOpen(true);
      setActive((i) => {
        const n = matches.length;
        return e.key === "ArrowDown" ? (i + 1) % n : (i - 1 + n) % n;
      });
    } else if (e.key === "Enter") {
      if (open && matches[active]) {
        e.preventDefault();
        choose(matches[active]);
      }
    } else if (e.key === "Escape") {
      // Explicit cancel — the one path that discards what was typed.
      setQuery("");
      setOpen(false);
    } else if (e.key === "Tab") {
      commitRef.current();
    }
  }

  return (
    <div ref={wrap} className="relative">
      <input
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        disabled={disabled}
        value={open ? query : selected ? `${selected.code} · ${selected.city}` : ""}
        placeholder={placeholder}
        onFocus={() => !disabled && setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
        onBlur={(e) => {
          // Ignore blur caused by clicking an option inside this control.
          if (wrap.current?.contains(e.relatedTarget as Node)) return;
          commitRef.current();
        }}
        className="w-full rounded-lg border border-neutral-200 bg-[var(--surface)] px-2.5 py-2 text-sm outline-none focus:border-neutral-900 disabled:opacity-60 dark:border-neutral-800 dark:focus:border-white"
      />

      {open && matches.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-64 w-full min-w-[220px] overflow-auto rounded-lg border border-neutral-200 bg-[var(--surface)] py-1 shadow-lg dark:border-neutral-700"
        >
          {matches.map((a, i) => (
            <li key={a.code} role="option" aria-selected={i === active}>
              <button
                type="button"
                // mousedown fires before the input blurs, so the click always lands
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(a);
                }}
                onMouseEnter={() => setActive(i)}
                className={`flex w-full items-baseline gap-2 px-2.5 py-1.5 text-left text-sm ${
                  i === active ? "bg-neutral-100 dark:bg-neutral-800" : ""
                }`}
              >
                <span className="w-9 shrink-0 font-mono text-xs">{a.code}</span>
                <span className="truncate">{a.city}</span>
                <span className="ml-auto shrink-0 text-[10px] text-neutral-400">{a.state}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {open && query.trim() && matches.length === 0 && (
        <div className="absolute z-20 mt-1 w-full rounded-lg border border-neutral-200 bg-[var(--surface)] px-2.5 py-2 text-xs text-neutral-500 shadow-lg dark:border-neutral-700">
          No US airport matches “{query.trim()}”.
        </div>
      )}
    </div>
  );
}
