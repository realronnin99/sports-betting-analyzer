/** The app's mark. The same shape is in src/app/icon.svg and apple-icon.tsx. `draws` plays it once: the ring, then the line shooting out. */
export function Logo({ className = "size-8", draws = false }: { className?: string; draws?: boolean }) {
  return (
    <svg viewBox="17 14 68 68" className={`shrink-0 ${className}`} fill="none" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M66.5 26.5A29 29 0 1 0 76.5 41" pathLength={1} className={`stroke-accent ${draws ? "draw" : ""}`} />
      <path d="M34 60l11-12.5 9.5 7.5L79 23" pathLength={1} className={`stroke-ink ${draws ? "draw draw-late" : ""}`} />
    </svg>
  );
}
