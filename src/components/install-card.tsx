"use client";

import { Smartphone, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { createStore, notify, subscribe, useBets, useSyncCode } from "@/lib/bet-store";
import { APP_NAME } from "@/lib/brand";
import { useAgeConfirmed } from "./age-gate";

const hiddenStore = createStore("betorbit.install.v1", (raw) => raw === "true");
/** Chrome's own install prompt. Safari has no such thing, so people get the steps instead. */
type InstallEvent = Event & { prompt: () => Promise<unknown> };

const isInstalled = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
/** iPads say they're Macs, but no Mac has a touchscreen. */
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isPhone = () => isApple() || /Android/.test(navigator.userAgent);

/** Phone browsers only: how to put the app on the Home Screen. */
export function InstallCard() {
  const show = useSyncExternalStore(subscribe, () => isPhone() && !isInstalled() && !hiddenStore.read(), () => false);
  const isAdult = useAgeConfirmed();
  const bets = useBets();
  const code = useSyncCode();
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState<InstallEvent | null>(null);
  useEffect(() => {
    const keep = (e: Event) => { e.preventDefault(); setPrompt(e as InstallEvent); };
    addEventListener("beforeinstallprompt", keep);
    return () => removeEventListener("beforeinstallprompt", keep);
  }, []);
  if (!show || !isAdult) return null;
  const steps = isApple()
    ? ["Tap the Share button (a square with an arrow). If you don't see it, tap the three dots first.", "Scroll down and tap Add to Home Screen.", `Tap Add, then open ${APP_NAME} from its new icon.`]
    : ["Tap the three dots at the top of your browser.", "Tap Add to Home screen or Install app.", `Open ${APP_NAME} from its new icon.`];
  return (
    <section aria-labelledby="install-title" className="card mt-3 px-4 py-3">
      <div className="flex items-center gap-3">
        <Smartphone className="size-5 shrink-0 text-accent" aria-hidden="true" />
        <div className="min-w-0 flex-1"><h2 id="install-title" className="font-semibold">Keep {APP_NAME} on your phone</h2><p className="mt-0.5 text-sm text-muted">Add it to your Home Screen. Nothing to download.</p></div>
        <button type="button" aria-label="Hide this" className="-mr-2 flex size-11 shrink-0 cursor-pointer items-center justify-center text-muted hover:text-ink" onClick={() => { hiddenStore.write(true); notify(); }}><X className="size-5" /></button>
      </div>
      {open ? (
        <div className="enter mt-3 border-t border-line pt-3">
          <ol className="grid gap-2.5 text-sm">
            {steps.map((s, i) => <li key={s} className="flex gap-3"><span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-bold text-accent">{i + 1}</span><span className="pt-0.5">{s}</span></li>)}
          </ol>
          {bets?.length && isApple() ? <p className="mt-3 text-sm text-warn">{code ? "The new icon starts empty. Connect it with your sync code on the Bets page." : "The new icon starts empty, so turn on sync or save a backup on the Bets page first."}</p> : null}
        </div>
      ) : <button type="button" className="btn mt-3 w-full" onClick={() => { if (prompt) { setPrompt(null); void prompt.prompt(); } else setOpen(true); }}>{prompt ? "Add to Home Screen" : "Show me how"}</button>}
    </section>
  );
}
