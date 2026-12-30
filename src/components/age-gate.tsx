"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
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

export function AgeGate() {
  const ok = useAgeConfirmed();
  const path = usePathname();
  return ok || OPEN_PAGES.includes(path) ? null : <Question />;
}

function Question() {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [refused, setRefused] = useState(false);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    heading.current?.focus();
  }, [refused]);
  return (
    // Some browsers close a dialog on a second Escape whatever the page says, so open it again.
    <dialog ref={dialog} onCancel={(e) => e.preventDefault()} onClose={() => dialog.current?.showModal()} aria-labelledby="age-title"
      className="m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-sm overflow-y-auto rounded-2xl border border-line bg-card p-6 text-center text-ink backdrop:bg-page">
      <p className="flex items-center justify-center gap-2 font-bold tracking-tight"><Logo className="size-8" />{APP_NAME}</p>
      <h2 ref={heading} tabIndex={-1} id="age-title" className="mt-5 text-2xl font-bold tracking-tight outline-none!">{refused ? "Come back when you're 21" : "Are you 21 or older?"}</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        {refused ? <>This app is only for adults of betting age. If gambling is causing problems for you or someone you know, free help is available at <a href="tel:18004262537" className="text-ink underline underline-offset-2">1-800-GAMBLER</a>.</>
          : "This app compares sports betting prices. It never takes bets or money."}
      </p>
      {refused ? <button type="button" className="btn mt-6 w-full" onClick={() => setRefused(false)}>Go back</button> : (
        <>
          <div className="mt-6 grid grid-cols-2 gap-3">
            <button type="button" className="btn" onClick={() => setRefused(true)}>No</button>
            <button type="button" className="btn btn-primary" onClick={() => { confirmed = true; ageStore.write(true); notify(); }}>Yes, I am</button>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-muted">By continuing you agree to the <Link href="/terms" className="text-ink underline underline-offset-2">Terms</Link> and <Link href="/privacy" className="text-ink underline underline-offset-2">Privacy policy</Link>.</p>
        </>
      )}
    </dialog>
  );
}
