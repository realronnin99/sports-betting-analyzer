import type { Metadata } from "next";
import { Suspense } from "react";
import { Empty, Loading, PageHeader } from "@/components/ui";
import { getRequestProvider } from "@/lib/data/request";
import { pct } from "@/lib/format";

/** Not linked from the app, and kept out of search engines. It isn't locked, so it must only show harmless numbers. */
export const metadata: Metadata = { title: "Data allowance", robots: { index: false, follow: false } };

async function Allowance() {
  const usage = await (await getRequestProvider()).usage?.();
  if (!usage) return <Empty title="Sample data has no allowance">This fills in once the app uses real data.</Empty>;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {usage.map(({ name, used, limit }) => {
        const share = used !== null && limit ? Math.min(1, used / limit) : null;
        return (
          <section key={name} className="card p-5">
            <h2 className="text-sm text-muted">{name}</h2>
            {used === null ? <p className="mt-2 text-sm">Usage couldn&apos;t be loaded. Try again in a few minutes.</p> : (
              <>
                <p className="mt-1 text-3xl font-bold tabular-nums">{limit === null ? used.toLocaleString("en-US") : Math.max(0, limit - used).toLocaleString("en-US")} <span className="text-base font-normal text-muted">{limit === null ? "used this month" : "left this month"}</span></p>
                {share === null ? null : (
                  <>
                    <div role="progressbar" aria-label={`${name} used`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} className="mt-3 h-2 overflow-hidden rounded-full bg-raised">
                      <div className={`h-full rounded-full ${share >= 0.95 ? "bg-loss" : share >= 0.8 ? "bg-warn" : "bg-accent"}`} style={{ width: `${share * 100}%` }} />
                    </div>
                    <p className="mt-2 text-sm text-muted">{used.toLocaleString("en-US")} of {limit!.toLocaleString("en-US")} used ({pct(share)})</p>
                  </>
                )}
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}

export default function OwnerPage() {
  return (
    <>
      <PageHeader title="Data allowance">For the app&apos;s owner. Everyone who uses the app shares this. Odds are checked once a day however many people visit, but more visitors can use up player props faster.</PageHeader>
      <Suspense fallback={<Loading />}><Allowance /></Suspense>
    </>
  );
}
