"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { HEIGHT_KEY } from "@/lib/home-height";

const nothing = () => () => {};

/**
 * The dashboard's personal cards. They depend on what's stored on this device, so the server can't draw
 * them; until the browser does, their space is held so the games below don't jump.
 */
export function HomeTop({ children }: { children: React.ReactNode }) {
  const isReady = useSyncExternalStore(nothing, () => true, () => false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isReady || !box.current) return;
    const watcher = new ResizeObserver(([entry]) => {
      // Hidden pages measure as nothing, but so does someone with no cards.
      if (!(entry.target as HTMLElement).offsetParent) return;
      const height = Math.round(entry.contentRect.height);
      try { localStorage.setItem(HEIGHT_KEY, String(height)); } catch { /* The page still works, it only jumps once. */ }
    });
    watcher.observe(box.current);
    return () => watcher.disconnect();
  }, [isReady]);
  if (!isReady) return <div role="status" className="h-[var(--home-top,17rem)] overflow-hidden"><div className="card h-[4.5rem] animate-pulse" /><span className="sr-only">Loading</span></div>;
  // A flow root keeps the cards' outer margins inside, so the measured height is the whole of it.
  return <div ref={box} className="flow-root">{children}</div>;
}
