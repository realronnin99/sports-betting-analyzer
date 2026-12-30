import type { Metadata } from "next";
import { Suspense } from "react";
import { BetTracker } from "@/components/bet-tracker";
import { getProvider } from "@/lib/data";
import { canProve } from "@/lib/data/proven";
import { isSyncAvailable } from "@/lib/data/sync-storage";
import { Loading, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Bet tracker" };

export default function BetsPage() {
  const { results, pregamePrices, info } = getProvider();
  const autoSettle = Boolean(results) && info.hasProps;
  return (
    <>
      <PageHeader title="Bet tracker">Record bets and see how they really perform. This app never places bets.</PageHeader>
      <Suspense fallback={<Loading />}><BetTracker autoSettle={autoSettle} hasPrices={Boolean(pregamePrices)} canSync={isSyncAvailable()} canProve={canProve()} /></Suspense>
    </>
  );
}
