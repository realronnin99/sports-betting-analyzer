import type { Metadata } from "next";
import { Suspense } from "react";
import { TeamList } from "@/components/team-list";
import { Loading, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Your teams" };

export default function TeamsPage() {
  return (
    <>
      <PageHeader title="Your teams">Tap the teams you care about. Their games and players show first, and they sync with your bets if sync is on.</PageHeader>
      <Suspense fallback={<Loading />}><TeamList /></Suspense>
    </>
  );
}
