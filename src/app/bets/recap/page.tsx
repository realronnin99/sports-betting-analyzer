import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading, PageHeader } from "@/components/ui";
import { WeekRecap } from "@/components/week-recap";
import { getProvider } from "@/lib/data";

export const metadata: Metadata = { title: "Weekly recap" };

export default function RecapPage() {
  const { results, pregamePrices, info } = getProvider();
  return (
    <>
      <Link href="/bets" className="-mt-2 mb-2 inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-ink"><ChevronLeft className="size-4" aria-hidden="true" />Bet tracker</Link>
      <PageHeader title="Weekly recap">How your bets did, Monday to Sunday, by the day of the game.</PageHeader>
      <Suspense fallback={<Loading />}><WeekRecap settle={Boolean(results) && info.hasProps} prices={Boolean(pregamePrices)} /></Suspense>
    </>
  );
}
