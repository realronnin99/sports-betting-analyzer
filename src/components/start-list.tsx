"use client";

import { Check, ChevronRight, X } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { createStore, notify, subscribe, useBets, useFollows } from "@/lib/bet-store";
import { useMyBooks } from "@/lib/use-books";
import { LinkHint } from "./link-hint";

const hiddenStore = createStore("betorbit.checklist.v1", (raw) => raw === "true");

/** What to set up first, all in one card. Goes away with the first bet, or when it's closed. */
export function StartList() {
  const isHidden = useSyncExternalStore(subscribe, hiddenStore.read, () => true);
  const [books, teams, bets] = [useMyBooks(), useFollows(), useBets()];
  if (isHidden || !books || !teams || !bets || bets.length) return null;
  const steps = [
    { label: "Pick your sportsbooks", href: "/sportsbooks", isDone: books.length > 0 },
    { label: "Follow your teams", href: "/teams", isDone: teams.length > 0 },
    { label: "Add your first bet", href: "/bets", isDone: false },
  ];
  const done = steps.filter((s) => s.isDone).length;
  return (
    <section aria-labelledby="start-title" className="card mb-3 overflow-hidden">
      <div className="flex items-center justify-between gap-3 pt-1 pr-1 pl-4">
        <h2 id="start-title" className="font-semibold">Get started <span className="text-sm font-normal text-muted">{done} of {steps.length} done</span></h2>
        <button type="button" aria-label="Hide this" className="flex size-11 shrink-0 cursor-pointer items-center justify-center text-muted hover:text-ink" onClick={() => { hiddenStore.write(true); notify(); }}><X className="size-5" aria-hidden="true" /></button>
      </div>
      <ol className="pb-1.5">
        {steps.map(({ label, href, isDone }, i) => (
          <li key={href}>
            {isDone ? (
              <p className="flex min-h-12 items-center gap-3 px-4 text-muted"><span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent"><Check className="size-4" aria-hidden="true" /></span>{label}<span className="sr-only">: done</span></p>
            ) : (
              <Link href={href} className="relative flex min-h-12 items-center gap-3 px-4 font-medium hover:bg-raised">
                <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full border border-accent text-xs font-bold text-accent">{i + 1}</span>
                <span className="flex-1">{label}</span><ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" /><LinkHint />
              </Link>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
