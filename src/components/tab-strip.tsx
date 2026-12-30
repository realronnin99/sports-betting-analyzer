"use client";

import { useEffect, useRef } from "react";

/** A row of tabs that scrolls sideways on phones, starting with the chosen one in view. */
export function TabStrip({ label, current, children }: { label: string; current?: string; children: React.ReactNode }) {
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const [strip, tab] = [nav.current, nav.current?.querySelector<HTMLElement>("[aria-current]")];
    if (strip && tab) strip.scrollLeft = tab.offsetLeft - (strip.clientWidth - tab.offsetWidth) / 2;
  }, [current]);
  return <nav ref={nav} aria-label={label} className="relative -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0">{children}</nav>;
}
