import type { Metadata } from "next";
import { SlipCheck } from "@/components/slip-check";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Slip Check" };

export default function CheckPage() {
  return (
    <>
      <PageHeader title="Slip Check">See what a bet really costs before you place it.</PageHeader>
      <SlipCheck />
    </>
  );
}
