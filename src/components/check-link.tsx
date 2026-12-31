"use client";

import { ChevronRight, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useBets } from "@/lib/bet-store";
import { LinkHint } from "./link-hint";

/** One slim line until there's a bet, so a new person reaches the games sooner. */
export function CheckLink() {
  const bets = useBets();
  if (!bets) return null;
  const isNew = !bets.length;
  return (
    <Link href="/check" className={`card relative mb-3 flex items-center gap-3 px-4 hover:bg-raised ${isNew ? "min-h-12" : "min-h-[4.5rem] border-accent/40! py-3"}`}>
      <ShieldCheck className="size-6 shrink-0 text-accent" aria-hidden="true" />
      <span className="min-w-0 flex-1"><span className={`block ${isNew ? "font-medium" : "font-semibold"}`}>Check a bet before you place it</span>{isNew ? null : <span className="mt-0.5 block text-sm text-muted">See if the price is fair and who pays more.</span>}</span>
      <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" /><LinkHint />
    </Link>
  );
}
