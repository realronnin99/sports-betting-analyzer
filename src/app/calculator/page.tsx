import type { Metadata } from "next";
import { OddsCalculator } from "@/components/calculator";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Odds calculator" };

export default function CalculatorPage() {
  return (
    <>
      <PageHeader title="Odds calculator">Turn American odds into probabilities and see the book&apos;s margin.</PageHeader>
      <OddsCalculator />
    </>
  );
}
