import type { Metadata } from "next";
import { TailBet } from "@/components/tail-bet";
import { PageHeader } from "@/components/ui";
import { APP_NAME } from "@/lib/brand";

const title = "A friend shared a bet with you";
const description = "See the pick, check the price and track it. Free, with no account.";

export const metadata: Metadata = {
  title: "Shared bet", description, robots: { index: false },
  openGraph: { type: "website", siteName: APP_NAME, title, description, images: "/opengraph-image" },
};

export default function TailPage() {
  return (
    <>
      <PageHeader title="Shared bet">Someone sent you their bet. {APP_NAME} isn&apos;t recommending it.</PageHeader>
      <TailBet />
    </>
  );
}
