import type { Metadata } from "next";
import { Suspense } from "react";
import { PropList } from "@/components/prop-list";
import { Empty, LeagueTabs, Loading, PageHeader } from "@/components/ui";
import { getProvider } from "@/lib/data";
import { getRequestProvider } from "@/lib/data/request";
import { parseLeague } from "@/lib/leagues";
import { toPropRow } from "@/lib/prop-row";

export const metadata: Metadata = { title: "Player props" };

async function Props({ searchParams }: { searchParams: PageProps<"/props">["searchParams"] }) {
  const league = parseLeague((await searchParams).league);
  const props = await (await getRequestProvider()).listProps({ league });
  return (
    <>
      <LeagueTabs base="/props" current={league} />
      <PropList key={league ?? "all"} rows={props.map(toPropRow)} searchable />
    </>
  );
}

export default function PropsPage({ searchParams }: PageProps<"/props">) {
  const { isSimulated, hasProps } = getProvider().info;
  if (!hasProps) return <><PageHeader title="Player props" /><Empty title="Player props aren't available">The current data source doesn&apos;t include them.</Empty></>;
  return (
    <>
      <PageHeader title="Player props">
        Recent history, projections and prices for player statistics.{isSimulated ? " The players shown are fictional." : ""}
      </PageHeader>
      <Suspense fallback={<Loading />}><Props searchParams={searchParams} /></Suspense>
    </>
  );
}
