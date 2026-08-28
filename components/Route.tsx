/**
 * Airport pair with a properly aligned arrow.
 *
 * The "→" character is centred on the font's math axis, which sits noticeably
 * below the visual middle of all-caps text like DCA→ORD. Drawing it instead lets
 * us place it on the cap-height midline, and it stays consistent whatever the
 * surrounding font does.
 */
export function Arrow({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 20 10"
      aria-hidden="true"
      focusable="false"
      className={`inline-block h-[0.5em] w-[1em] ${className}`}
      /* Bottom of an inline-block sits on the baseline, so its centre lands at
         h/2 = 0.25em. Caps are centred near 0.35em, hence the 0.1em lift. */
      style={{ verticalAlign: "0.1em" }}
    >
      <path
        d="M1 5h16M13 1.5 17 5l-4 3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** `DCA → ORD`, for the many places a leg is named inline. */
export function Route({ from, to, className = "" }: { from: string; to: string; className?: string }) {
  return (
    <span className={`whitespace-nowrap ${className}`}>
      {from}
      <Arrow className="mx-[0.15em] text-neutral-400" />
      {to}
    </span>
  );
}
