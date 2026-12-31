"use client";

import { ChevronRight, Layers, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { parseDraft, trackHref } from "@/lib/bet-link";
import { isBuilding, setBuilding, tapPick, useParlay, useParlayMessage } from "@/lib/parlay-store";
import { setChoosing } from "@/lib/watch-store";

const PRICE = 'a[href^="/bets?track=1"]';

/** While a parlay is being built, tapping any price adds it here, and this bar stays above the menu. */
export function ParlayBar() {
  const { isOn, picks } = useParlay();
  const message = useParlayMessage();
  const path = usePathname();

  // Every price in the app is a link to the bet form, so catching those covers all of them.
  useEffect(() => {
    const tap = (e: MouseEvent) => {
      if (!isBuilding() || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !(e.target instanceof Element)) return;
      const href = e.target.closest(PRICE)?.getAttribute("href");
      const pick = href && parseDraft(new URLSearchParams(href.slice(href.indexOf("?"))));
      if (!pick) return;
      e.preventDefault();
      e.stopPropagation();
      tapPick(pick);
    };
    window.addEventListener("click", tap, true);
    return () => window.removeEventListener("click", tap, true);
  }, []);

  if (!isOn) return null;
  // The address escapes everything that could end the quotes or the style tag.
  const chosen = picks.map((p) => `a[href="${trackHref(p)}"]`).join(",");
  return (
    <>
      {chosen ? <style>{`${chosen}{outline:2px solid var(--color-accent);outline-offset:1px}`}</style> : null}
      {path === "/parlay" ? null : (
        <aside aria-label="Parlay" className="parlay-bar fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 mx-auto flex max-w-xl items-center gap-1 rounded-2xl border border-accent bg-card p-1.5 shadow-lg md:bottom-4 md:left-24 lg:left-60">
          <div className="min-w-0 flex-1 px-2.5">
            <p className="flex items-center gap-2 text-sm font-semibold"><Layers className="size-4 shrink-0 text-accent" aria-hidden="true" />Parlay: {picks.length} {picks.length === 1 ? "pick" : "picks"}</p>
            <p role="status" className="truncate text-xs text-muted">{message || (picks.length ? "Tap a price to add another" : "Tap any price to add it")}</p>
          </div>
          {picks.length ? <Link href="/parlay" className="btn btn-primary shrink-0 px-3!">Review<ChevronRight className="-mr-1 size-4" aria-hidden="true" /></Link> : null}
          <button type="button" aria-label="Stop building" className="flex size-11 shrink-0 cursor-pointer items-center justify-center text-muted hover:text-ink" onClick={() => setBuilding(false)}><X className="size-5" aria-hidden="true" /></button>
        </aside>
      )}
    </>
  );
}

/** Starts or stops a parlay on pages that show prices. */
export function ParlaySwitch({ className = "" }: { className?: string }) {
  const { isOn, picks } = useParlay();
  return (
    <button type="button" aria-pressed={isOn} onClick={() => { setChoosing(false); setBuilding(!isOn); }}
      className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-medium ${isOn ? "border-accent bg-accent-soft text-accent" : "border-line bg-card text-muted hover:text-ink"} ${className}`}>
      <Layers className="size-4" aria-hidden="true" />{isOn ? "Building a parlay" : picks.length ? `Continue parlay (${picks.length})` : "Build a parlay"}
    </button>
  );
}
