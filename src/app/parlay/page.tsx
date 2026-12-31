import type { Metadata } from "next";
import { ParlayView } from "@/components/parlay-view";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Parlay builder" };

export default function ParlayPage() {
  return (
    <>
      <PageHeader title="Your parlay">See which sportsbook pays the most, and how likely it is to hit.</PageHeader>
      <ParlayView />
    </>
  );
}
