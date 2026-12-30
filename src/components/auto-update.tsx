"use client";

import { RefreshCw } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

async function latestVersion(): Promise<string | null> {
  try {
    const response = await fetch("/version.json", { cache: "no-store" });
    const { version } = (await response.json()) as { version?: unknown };
    return response.ok && typeof version === "string" ? version : null;
  } catch {
    return null; // offline: ask again next time
  }
}

/** After this long away, prices, start times and results on screen are out of date. */
const AWAY_MS = 30 * 60_000;

/** Home Screen apps stay open for days, so load what's new when the person comes back. */
export function AutoUpdate() {
  const pathname = usePathname();
  const typed = useRef(false);
  const [ready, setReady] = useState(false);

  useEffect(() => { typed.current = false; }, [pathname]);
  useEffect(() => {
    let running: string | null = null;
    let leftAt: number | null = null;
    // Never throw away something half entered.
    const isBusy = () => typed.current || document.querySelector("dialog[open]") !== null;
    const check = async () => {
      if (document.visibilityState !== "visible") {
        leftAt = Date.now();
        return;
      }
      const isStale = leftAt !== null && Date.now() - leftAt > AWAY_MS;
      leftAt = null;
      const latest = await latestVersion();
      running ??= latest;
      // Offline: what's on screen beats an error page.
      if (!latest) return;
      if (isBusy()) setReady(latest !== running);
      else if (isStale || latest !== running) location.reload();
    };
    const onInput = () => { typed.current = true; };
    void check();
    document.addEventListener("visibilitychange", check);
    document.addEventListener("input", onInput);
    return () => {
      document.removeEventListener("visibilitychange", check);
      document.removeEventListener("input", onInput);
    };
  }, []);

  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 flex justify-center px-4 md:bottom-6">
      {ready ? <button type="button" className="btn btn-primary pointer-events-auto shadow-lg" onClick={() => location.reload()}><RefreshCw className="size-4" aria-hidden="true" />New version ready. Update</button> : null}
    </div>
  );
}
