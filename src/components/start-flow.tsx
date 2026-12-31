"use client";

import { ChevronRight, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createStore, notify, subscribe, useBets, useFollows } from "@/lib/bet-store";
import { useMyBooks } from "@/lib/use-books";
import { useAgeConfirmed } from "./age-gate";
import { BookPicker } from "./book-picker";

/** Set once someone finishes or turns down the quick start. */
const doneStore = createStore("betorbit.start.v1", (raw) => raw === "true");
const finish = () => { doneStore.write(true); notify(); };

/** Two questions, then tonight's games. `teams` is the team list. */
export function StartFlow({ books, teams }: { books: string[]; teams: React.ReactNode }) {
  const [step, setStep] = useState<1 | 2>(1);
  const heading = useRef<HTMLHeadingElement>(null);
  const isFirst = useRef(true);
  const router = useRouter();
  const count = useFollows()?.length ?? 0;
  useEffect(() => {
    if (isFirst.current) { isFirst.current = false; return; }
    window.scrollTo(0, 0);
    heading.current?.focus();
  }, [step]);
  const leave = () => { finish(); router.push("/games"); };
  return (
    <div className={`mx-auto ${step === 1 ? "max-w-2xl" : "max-w-4xl"}`}>
      <div className="flex min-h-11 items-center justify-between gap-4">
        <p className="text-sm text-muted">Step {step} of 2</p>
        <button type="button" className="-mr-3 min-h-11 cursor-pointer px-3 text-sm text-muted hover:text-ink" onClick={() => (step === 1 ? setStep(2) : leave())}>Skip</button>
      </div>
      <h1 ref={heading} tabIndex={-1} className="mt-1 text-3xl font-bold tracking-tight text-balance outline-none!">{step === 1 ? "Which sportsbooks do you use?" : "Which teams do you follow?"}</h1>
      <p className="mt-1.5 mb-5 text-sm leading-relaxed text-muted">{step === 1 ? "We'll show the best price you can actually bet. You're not linking anything, and we never ask for a password." : "Their games and players will show first."}</p>
      {step === 1 ? <BookPicker books={books} label="Next" onSaved={() => setStep(2)} /> : (
        <>
          {teams}
          <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 mt-6 grid grid-cols-[auto_1fr] gap-3 rounded-2xl border border-line bg-card p-2 shadow-lg md:bottom-4">
            <button type="button" className="btn" onClick={() => setStep(1)}>Back</button>
            <button type="button" className="btn btn-primary" onClick={leave}>{count ? "See the games" : "Skip to the games"}</button>
          </div>
        </>
      )}
    </div>
  );
}

/** Offers the quick start to anyone with a bet who hasn't picked their sportsbooks. Before that, StartList does. */
export function StartCard() {
  const isDone = useSyncExternalStore(subscribe, doneStore.read, () => true);
  const books = useMyBooks();
  const bets = useBets();
  const isAdult = useAgeConfirmed();
  if (isDone || !bets?.length || !books || books.length || !isAdult) return null;
  return (
    <section aria-labelledby="start-title" className="card mb-3 flex items-center gap-1 border-accent! bg-accent-soft! pr-1">
      <Link href="/start" className="flex min-h-[4.5rem] min-w-0 flex-1 items-center gap-3 py-3 pl-4">
        <Sparkles className="size-6 shrink-0 text-accent" aria-hidden="true" />
        <span className="min-w-0 flex-1"><span id="start-title" className="block font-semibold">Pick your sportsbooks</span><span className="mt-0.5 block text-sm text-muted">So &ldquo;best price&rdquo; means one you can bet.</span></span>
        <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
      </Link>
      <button type="button" aria-label="Hide this" className="flex size-11 shrink-0 cursor-pointer items-center justify-center text-muted hover:text-ink" onClick={finish}><X className="size-5" aria-hidden="true" /></button>
    </section>
  );
}
