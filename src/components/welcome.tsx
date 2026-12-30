"use client";

import { APP_NAME } from "@/lib/brand";
import { useAgeConfirmed } from "./age-gate";
import { Camera, Check, Pencil, Scale, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createStore, notify, subscribe, useBets, useSyncCode } from "@/lib/bet-store";
import { Logo } from "./logo";

const seenStore = createStore("betorbit.welcome.v1", (raw) => raw !== null);

function Example({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-raised/50 p-4">
      <p className="mb-2 text-xs text-muted">Example, not real prices</p>
      {children}
    </div>
  );
}

const STEPS = [
  {
    title: "Find the best price",
    text: `Sportsbooks often pay different amounts for the same bet. ${APP_NAME} lines them up and points out the ones that pay clearly more.`,
    picture: (
      <Example>
        <ul className="grid gap-1.5 text-sm tabular-nums">
          {[["Book A", "−115"], ["Book B", "+104"], ["Book C", "−110"]].map(([book, odds]) => (
            <li key={book} className={`flex items-center justify-between rounded-lg px-3 py-2 ${odds.startsWith("+") ? "bg-accent-soft font-semibold text-accent" : "text-muted"}`}>
              <span>{book}{odds.startsWith("+") ? " · best price" : ""}</span><span>{odds}</span>
            </li>
          ))}
        </ul>
      </Example>
    ),
  },
  {
    title: "Track every bet",
    text: "Add a bet in seconds. Most mark themselves won or lost the morning after the game, and you see your real profit.",
    picture: (
      <ul className="grid gap-2 text-sm">
        {[[Camera, "Scan a screenshot of your bet slip"], [Scale, "Tap any price on the Odds page"], [Pencil, "Or type it in on the Bets page"]].map(([Icon, text]) => {
          const I = Icon as typeof Camera;
          return <li key={text as string} className="flex items-center gap-3 rounded-xl border border-line bg-raised/50 px-4 py-3"><I className="size-5 shrink-0 text-accent" aria-hidden="true" />{text as string}</li>;
        })}
      </ul>
    ),
  },
  {
    title: "Know what to expect",
    text: "This app helps you compare and keep score. It can't tell you who will win.",
    picture: (
      <ul className="grid gap-2.5 text-sm">
        {["No pick is guaranteed, and most people lose money betting over time.", "It never places bets or asks for a sportsbook password.", "Your bets stay on this device unless you turn on sync.", "You can set a spending limit on the Bets page."].map((text) => (
          <li key={text} className="flex gap-3"><Check className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />{text}</li>
        ))}
      </ul>
    ),
  },
];

function WelcomeDialog({ onDone }: { onDone: (leaving: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [step, setStep] = useState(0);
  const { title, text, picture } = STEPS[step];
  const isLast = step === STEPS.length - 1;
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    // Otherwise the close button starts out highlighted.
    heading.current?.focus();
  }, []);
  return (
    <dialog ref={dialog} onClose={() => onDone(false)} aria-labelledby="welcome-title"
      className="m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-md overflow-y-auto rounded-2xl border border-line bg-card p-5 text-ink">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-2 font-bold tracking-tight"><Logo className="size-7" />{APP_NAME}</p>
        <button type="button" aria-label="Close" className="-mr-2 flex size-11 cursor-pointer items-center justify-center text-muted hover:text-ink" onClick={() => dialog.current?.close()}><X className="size-5" /></button>
      </div>
      <div key={step} className="enter mt-3 flex min-h-80 flex-col" aria-live="polite">
        <p className="text-xs text-muted">{step + 1} of {STEPS.length}</p>
        <h2 ref={heading} tabIndex={-1} id="welcome-title" className="mt-1 outline-none! text-2xl font-bold tracking-tight">{title}</h2>
        <p className="mt-2 mb-5 text-sm leading-relaxed text-muted">{text}</p>
        {picture}
      </div>
      <div aria-hidden="true" className="mt-5 flex justify-center gap-2">
        {STEPS.map((s, i) => <span key={s.title} className={`h-1.5 rounded-full transition-all ${i === step ? "w-6 bg-accent" : "w-1.5 bg-line"}`} />)}
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3">
        {step ? <button type="button" className="btn" onClick={() => setStep(step - 1)}>Back</button> : <button type="button" className="btn" onClick={() => dialog.current?.close()}>Skip</button>}
        {isLast ? <Link href="/bets" className="btn btn-primary" onClick={() => onDone(true)}>Add a bet</Link> : <button type="button" className="btn btn-primary" onClick={() => setStep(step + 1)}>Next</button>}
      </div>
    </dialog>
  );
}

/** Opens once for newcomers on the dashboard, and again from the "Take the tour" link. */
export function Welcome() {
  const router = useRouter();
  const asked = useSearchParams().has("tour");
  const seen = useSyncExternalStore(subscribe, seenStore.read, () => true);
  const bets = useBets();
  const code = useSyncCode();
  const isAdult = useAgeConfirmed();
  if (!isAdult) return null;
  if (!asked && (seen || !bets || bets.length || code)) return null;
  return (
    <WelcomeDialog onDone={(leaving) => {
      seenStore.write(true);
      notify();
      if (asked && !leaving) router.replace("/", { scroll: false });
    }} />
  );
}
