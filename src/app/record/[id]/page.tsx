import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProvenView } from "@/components/proven-view";
import { Empty, Loading } from "@/components/ui";
import { canProve, loadProven } from "@/lib/data/proven";
import { isRecordId, type ProvenRecord } from "@/lib/proven";

/** People share these themselves, so search engines shouldn't list them. */
export const metadata: Metadata = { title: "Proven record", robots: { index: false } };

async function Proven({ params }: { params: PageProps<"/record/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  if (!isRecordId(id) || !canProve()) notFound();
  const now = new Date().getTime();
  let record: ProvenRecord | null;
  try {
    record = await loadProven(id, now);
  } catch (e) {
    console.error(e instanceof Error ? e.message : "Record failed");
    return <Empty title="Couldn't load this record" isPage>Try again in a minute.</Empty>;
  }
  if (!record) notFound();
  return <ProvenView id={id} record={record} now={now} />;
}

export default function RecordPage({ params }: PageProps<"/record/[id]">) {
  return <Suspense fallback={<Loading />}><Proven params={params} /></Suspense>;
}
