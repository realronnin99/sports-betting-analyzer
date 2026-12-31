"use client";

import { Camera, Scale, TrendingUp } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createStore, notify, subscribe } from "@/lib/bet-store";
import { APP_NAME } from "@/lib/brand";
import { Logo } from "./logo";

const ageStore = createStore("betorbit.age.v1", (raw) => raw === "true");
/** Kept for this visit when the browser won't store anything. */
let confirmed = false;
const isConfirmed = () => confirmed || ageStore.read();
/** True while the page loads, so the question never flashes for someone who already answered. */
export const useAgeConfirmed = () => useSyncExternalStore(subscribe, isConfirmed, () => true);

/** People should be able to read these before agreeing to anything. */
const OPEN_PAGES = ["/privacy", "/terms"];

const FEATURES = [
  { icon: Scale, title: "Compare the odds", text: "See which sportsbook pays more for the same bet." },
  { icon: Camera, title: "Scan your slip", text: "Add a bet from a screenshot." },
  { icon: TrendingUp, title: "See how you really do", text: "Your true profit and win rate, good or bad." },
];

export function AgeGate() {
  const ok = useAgeConfirmed();
  const path = usePathname();
  return ok || OPEN_PAGES.includes(path) ? null : <Question />;
}

function Question() {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [refused, setRefused] = useState(false);
  const path = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    heading.current?.focus();
  }, [refused]);
  return (
    // Some browsers close a dialog on a second Escape whatever the page says, so open it again.
    <dialog ref={dialog} onCancel={(e) => e.preventDefault()} onClose={() => dialog.current?.showModal()} aria-labelledby="gate-title"
      className="m-auto max-h-[96dvh] w-[calc(100%-1.5rem)] max-w-sm overflow-y-auto rounded-3xl border border-line bg-card px-5 py-6 text-center text-ink backdrop:bg-page sm:px-6">
      <Logo draws={!refused} className="mx-auto size-16" />
      <p className="mt-2 font-bold tracking-tight">{APP_NAME}</p>
      <h2 ref={heading} tabIndex={-1} id="gate-title" className="mt-3 text-[1.65rem] leading-tight font-bold tracking-tight text-balance outline-none!">{refused ? "Come back when you're 21" : "Find the best price. Track every bet."}</h2>
      {refused ? (
        <>
          <p className="mt-2 text-sm leading-relaxed text-muted">This app is only for adults of betting age. If gambling is causing problems for you or someone you know, free help is available at <a href="tel:18004262537" className="text-ink underline underline-offset-2">1-800-GAMBLER</a>.</p>
          <button type="button" className="btn mt-6 w-full" onClick={() => setRefused(false)}>Go back</button>
        </>
      ) : (
        <>
          <ul className="mt-5 grid gap-3.5 text-left">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex items-center gap-3.5">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent"><Icon className="size-5" aria-hidden="true" /></span>
                <span><strong className="block text-sm font-semibold">{title}</strong><span className="block text-sm leading-snug text-muted">{text}</span></span>
              </li>
            ))}
          </ul>
          <p className="mt-5 text-xs leading-relaxed text-muted">Free, with no account. It never takes bets or money, and it can&apos;t tell you who will win.</p>
          <div className="sticky -bottom-6 -mx-1 -mb-6 mt-4 border-t border-line bg-card px-1 pt-4 pb-6">
            <h3 id="age-question" className="font-semibold">Are you 21 or older?</h3>
            <div role="group" aria-labelledby="age-question" className="mt-3 grid grid-cols-2 gap-3">
              <button type="button" className="btn" onClick={() => setRefused(true)}>No</button>
              <button type="button" className="btn btn-primary" onClick={() => { confirmed = true; ageStore.write(true); notify(); if (path === "/" && !location.search) router.push("/start"); }}>Yes, I am</button>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted">By continuing you agree to the <Link href="/terms" className="text-ink underline underline-offset-2">Terms</Link> and <Link href="/privacy" className="text-ink underline underline-offset-2">Privacy policy</Link>.</p>
          </div>
        </>
      )}
    </dialog>
  );
}
