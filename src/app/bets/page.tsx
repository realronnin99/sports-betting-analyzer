import type { Metadata } from "next";
import { Suspense } from "react";
import { BetTracker } from "@/components/bet-tracker";
import { Loading, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Bet tracker" };

export default function BetsPage() {
  return (
    <>
      <PageHeader title="Bet tracker">Record bets and see how they really perform. This app never places bets.</PageHeader>
      <Suspense fallback={<Loading />}><BetTracker /></Suspense>
    </>
  );
}
