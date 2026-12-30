import type { Metadata } from "next";
import { Suspense } from "react";
import { LocalTime } from "@/components/local-time";
import { PropList } from "@/components/prop-list";
import { Empty, LeagueTabs, Loading, PageHeader } from "@/components/ui";
import { getProvider } from "@/lib/data";
import { getRequestProvider } from "@/lib/data/request";
import { parseLeague } from "@/lib/leagues";
import { toPropRow } from "@/lib/prop-row";
import { LEAGUE_IDS, type PropMarket } from "@/lib/types";

export const metadata: Metadata = { title: "Player props" };

async function Props({ searchParams }: { searchParams: PageProps<"/props">["searchParams"] }) {
  const provider = await getRequestProvider();
  const { isSimulated } = provider.info;
  let league = parseLeague((await searchParams).league);
  let props: PropMarket[] = [];
  let updated: string | undefined;
  let problem = "";
  try {
    if (league || isSimulated) props = await provider.listProps({ league });
    else {
      // Real feeds have thousands of props, so open on the first league that has any.
      for (const id of LEAGUE_IDS) {
        league = id;
        props = await provider.listProps({ league });
        if (props.length) break;
      }
    }
    updated = league && (await provider.propsUpdatedAt?.(league));
  } catch (e) {
    // Keep the league tabs usable, and say why: the owner may only have a phone to debug with.
    console.error(e);
    problem = e instanceof Error ? e.message : "Unknown error";
  }
  return (
    <>
      <LeagueTabs base="/props" current={league} all={isSimulated} />
      {updated ? <p className="mb-4 text-sm text-muted">Player prices as of <LocalTime iso={updated} />. Lines move often, so confirm with the sportsbook.</p> : null}
      {problem ? (
        <Empty title="Couldn't load these player props">
          <p>Other leagues may still work.</p>
          <p className="mt-2 break-words">Details: {problem}</p>
        </Empty>
      ) : props.length ? <PropList key={league ?? "all"} rows={props.map(toPropRow)} searchable /> : <Empty title="No player props right now">Books usually post them within a day of the game. Try another league.</Empty>}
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
