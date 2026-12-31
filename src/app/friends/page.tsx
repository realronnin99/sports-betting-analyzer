import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { AlertsCard } from "@/components/alerts-card";
import { FriendsFeed } from "@/components/friends-feed";
import { Empty, Loading, PageHeader } from "@/components/ui";
import { canProve } from "@/lib/data/proven";

export const metadata: Metadata = { title: "Friends' picks", robots: { index: false } };

async function Feed() {
  await connection();
  return canProve() ? <><FriendsFeed /><AlertsCard /></> : <Empty title="Friends' picks aren't available">They need real prices and final scores, which this copy of the app doesn&apos;t have.</Empty>;
}

export default function FriendsPage() {
  return (
    <>
      <PageHeader title="Friends' picks">Picks your friends locked in before the game, with their real results.</PageHeader>
      <Suspense fallback={<Loading />}><Feed /></Suspense>
    </>
  );
}
