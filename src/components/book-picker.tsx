"use client";

import { Check, ChevronRight, Landmark } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { isMine } from "@/lib/books";
import { saveMyBooks, useMyBooks } from "@/lib/use-books";
import { Loading } from "./ui";

/** Every sportsbook, all on until someone turns one off. */
function BookPicker({ books, onSaved }: { books: string[]; onSaved: () => void }) {
  const mine = useMyBooks();
  const router = useRouter();
  const [edited, setEdited] = useState<string[] | null>(null);
  const [state, setState] = useState<"idle" | "saving" | "failed">("idle");
  if (!mine) return <Loading />;
  const chosen = edited ?? books.filter((b) => isMine(b, mine));
  const save = async () => {
    setState("saving");
    if (!(await saveMyBooks(chosen.length === books.length ? [] : chosen))) return setState("failed");
    setState("idle");
    // Pages already loaded still show the old best prices.
    router.refresh();
    onSaved();
  };
  return (
    <>
      <ul className="grid gap-2 sm:grid-cols-2">
        {books.map((b) => {
          const isOn = chosen.includes(b);
          return (
            <li key={b} className="grid">
              <button type="button" aria-pressed={isOn} onClick={() => setEdited(isOn ? chosen.filter((c) => c !== b) : [...chosen, b])}
                className={`flex min-h-14 cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 text-left font-medium ${isOn ? "border-accent bg-accent-soft" : "border-line bg-card hover:border-muted"}`}>
                <span className={isOn ? "" : "text-muted"}>{b}</span><span className={`flex size-6 shrink-0 items-center justify-center rounded-full border ${isOn ? "border-accent bg-accent text-on-accent" : "border-line"}`}>{isOn ? <Check className="size-4" aria-hidden="true" /> : null}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p role="status" className="mt-3 text-sm text-muted">{chosen.length === books.length ? "All on." : chosen.length ? `${chosen.length} on, ${books.length - chosen.length} hidden.` : "Leave at least one on."}</p>
      <p className="mt-1 text-sm text-muted">Missing one? We don&apos;t have its prices.</p>
      {state === "failed" ? <p role="alert" className="mt-3 text-sm text-loss">That wasn&apos;t saved. Check your connection, and that your browser allows cookies.</p> : null}
      <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 mt-5 rounded-2xl border border-line bg-card p-2 shadow-lg md:bottom-4">
        <button type="button" className="btn btn-primary w-full" disabled={state === "saving" || !chosen.length} onClick={() => void save()}>{state === "saving" ? "Saving…" : "Save"}</button>
      </div>
    </>
  );
}

/** Newer browsers can tell whether the last page was ours; older ones only whether there was one. */
const canGoBack = () => ((window as { navigation?: { canGoBack: boolean } }).navigation?.canGoBack ?? history.length > 1);

export function BookSettings({ books }: { books: string[] }) {
  const router = useRouter();
  return <div className="max-w-2xl"><BookPicker books={books} onSaved={() => { if (canGoBack()) router.back(); else router.replace("/odds"); }} /></div>;
}

/** Says whose best prices a page shows, and leads to changing that. */
export function BooksLink({ className = "" }: { className?: string }) {
  const count = useMyBooks()?.length ?? 0;
  return (
    <Link href="/sportsbooks" className={`flex min-h-11 items-center gap-2 rounded-full border border-line bg-card px-4 text-sm font-medium text-muted hover:text-ink ${className}`}>
      <Landmark className="size-4" aria-hidden="true" />My sportsbooks{count ? ` (${count})` : ""}<ChevronRight className="-mr-1 size-4" aria-hidden="true" />
    </Link>
  );
}
