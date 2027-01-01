import type { Metadata } from "next";
import { Suspense } from "react";
import { PromoHelper } from "@/components/promo-helper";
import { Loading, PageHeader } from "@/components/ui";
import { getProvider } from "@/lib/data";
import { listBooks } from "@/lib/data/my-books";
import { addMoreBooks, listGamesOrNull } from "@/lib/data/request";
import { promoGames } from "@/lib/promos";

export const metadata: Metadata = { title: "Promo helper" };

/** The calculators still work when prices can't be loaded. */
async function Promos() {
  const listed = await listGamesOrNull();
  const games = listed && await addMoreBooks(listed);
  return <PromoHelper games={games && promoGames(games, new Date().getTime())} books={listBooks()} />;
}

export default function PromosPage() {
  const { isSimulated } = getProvider().info;
  return (
    <>
      <PageHeader title="Promo helper">See what a sportsbook promo is really worth and how to use it.{isSimulated ? " The games and prices here are simulated." : ""}</PageHeader>
      <Suspense fallback={<Loading />}><Promos /></Suspense>
    </>
  );
}
