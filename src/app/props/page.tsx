import type { Metadata } from "next";
import { Suspense } from "react";
import { LocalTime } from "@/components/local-time";
import { PropList } from "@/components/prop-list";
import { Empty, LeagueTabs, Loading, PageHeader } from "@/components/ui";
import { getProvider } from "@/lib/data";
import { getMyBooks } from "@/lib/data/my-books";
import { getRequestProvider } from "@/lib/data/request";
import { parseLeague, PROP_LEAGUES } from "@/lib/leagues";
import { toPropRow } from "@/lib/prop-row";
import type { PropMarket } from "@/lib/types";

export const metadata: Metadata = { title: "Player props" };

async function Props({ searchParams }: { searchParams: PageProps<"/props">["searchParams"] }) {
  const provider = await getRequestProvider();
  const { isSimulated } = provider.info;
  let league = parseLeague((await searchParams).league);
  if (!PROP_LEAGUES.some((l) => l.id === league)) league = undefined;
  let props: PropMarket[] = [];
  let updated: string | undefined;
  let failed = false;
  try {
    if (league || isSimulated) props = await provider.listProps({ league });
    else {
      // Real feeds have thousands of props, so open on the first league that has any.
      for (const { id } of PROP_LEAGUES) {
        league = id;
        props = await provider.listProps({ league });
        if (props.length) break;
      }
    }
    updated = league && (await provider.propsUpdatedAt?.(league));
  } catch (e) {
    // Keep the league tabs usable. The reason is for the owner, in the host's logs.
    console.error(e instanceof Error ? e.message : "Props request failed");
    failed = true;
  }
  const mine = await getMyBooks();
  return (
    <>
      <LeagueTabs base="/props" current={league} all={isSimulated} leagues={PROP_LEAGUES} />
      {updated ? <p className="mb-4 text-sm text-muted">Player prices as of <LocalTime iso={updated} />. Lines move often, so confirm with the sportsbook.</p> : null}
      {failed ? (
        <Empty title="Couldn't load these player props">
          <p>The data source isn&apos;t answering right now. Try another league, or come back in a few minutes.</p>
        </Empty>
      ) : props.length ? <PropList key={league ?? "all"} rows={props.map((p) => toPropRow(p, false, mine))} mine={mine} searchable /> : <Empty title="No player props right now">Books usually post them within a day of the game. Try another league.</Empty>}
    </>
  );
}

export default function PropsPage({ searchParams }: PageProps<"/props">) {
  const { isSimulated, hasProps } = getProvider().info;
  if (!hasProps) return <><PageHeader title="Player props" /><Empty title="Player props aren't available">The current data source doesn&apos;t include them.</Empty></>;
  return (
    <>
      <PageHeader title="Player props">
        {isSimulated ? "Recent history, projections and prices for player statistics. The players shown are fictional." : "Compare over and under prices for player statistics across sportsbooks."}
      </PageHeader>
      <Suspense fallback={<Loading />}><Props searchParams={searchParams} /></Suspense>
    </>
  );
}
