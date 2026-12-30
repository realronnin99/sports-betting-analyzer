"use client";

import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { onWin, type Win } from "@/lib/wins";

/** A short, quiet moment when a bet wins. Screen readers already hear the page's own message. */
export function WinToast() {
  const [win, setWin] = useState<(Win & { key: number }) | null>(null);
  useEffect(() => onWin((w) => setWin((last) => ({ ...w, key: (last?.key ?? 0) + 1 }))), []);
  useEffect(() => {
    if (!win) return;
    const timer = setTimeout(() => setWin(null), 4200);
    return () => clearTimeout(timer);
  }, [win]);
  if (!win) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-[calc(4rem+env(safe-area-inset-top))] z-40 flex justify-center px-4">
      <div key={win.key} className="win flex max-w-sm items-center gap-3.5 rounded-2xl border border-gain/50 bg-raised py-3 pr-5 pl-3.5 shadow-2xl shadow-black/60">
        <span className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-gain text-[#04130d]">
          <span className="win-ring absolute inset-0 rounded-full border-2 border-gain" />
          <Check className="size-6" strokeWidth={3} />
        </span>
        <span className="min-w-0"><span className="line-clamp-2 text-sm font-medium">{win.title}</span><span className="block text-xl font-bold text-gain tabular-nums">{win.amount}</span></span>
      </div>
    </div>
  );
}
