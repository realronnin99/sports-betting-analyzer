/** The BetOrbit mark. The same shape is in src/app/icon.svg and apple-icon.tsx. */
export function Logo({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="17 14 68 68" className={`shrink-0 ${className}`} fill="none" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M66.5 26.5A29 29 0 1 0 76.5 41" className="stroke-accent" />
      <path d="M34 60l11-12.5 9.5 7.5L79 23" className="stroke-ink" />
    </svg>
  );
}
