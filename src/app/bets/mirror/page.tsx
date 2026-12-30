import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Mirror } from "@/components/mirror";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Honest Mirror" };

export default function MirrorPage() {
  return (
    <>
      <Link href="/bets" className="mb-2 inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-ink"><ChevronLeft className="size-4" aria-hidden="true" />Bet tracker</Link>
      <PageHeader title="Honest Mirror">Your own bets, replayed without your habits.</PageHeader>
      <Mirror />
    </>
  );
}
