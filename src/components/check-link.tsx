import { ChevronRight, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { LinkHint } from "./link-hint";

export function CheckLink() {
  return (
    <Link href="/check" className="card relative mb-3 flex min-h-[4.5rem] items-center gap-3 border-accent/40! px-4 py-3 hover:bg-raised">
      <ShieldCheck className="size-6 shrink-0 text-accent" aria-hidden="true" />
      <span className="min-w-0 flex-1"><span className="block font-semibold">Check a bet before you place it</span><span className="mt-0.5 block text-sm text-muted">See if the price is fair and who pays more.</span></span>
      <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" /><LinkHint />
    </Link>
  );
}
