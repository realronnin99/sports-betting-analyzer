import type { Metadata } from "next";
import { AlertsCard } from "@/components/alerts-card";
import { Empty, PageHeader } from "@/components/ui";
import { WatchList } from "@/components/watch-list";
import { canProve } from "@/lib/data/proven";

export const metadata: Metadata = { title: "Alerts" };

export default function AlertsPage() {
  return (
    <>
      <PageHeader title="Alerts">Hear when a bet reaches the price you want. Prices here update about once a day.</PageHeader>
      {canProve() ? <div className="max-w-3xl"><WatchList /><AlertsCard /></div> : <Empty title="Alerts aren't available">They need real prices, which this copy of the app doesn&apos;t have.</Empty>}
    </>
  );
}
