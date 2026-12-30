import { getRequestProvider } from "@/lib/data/request";
import { LEAGUES } from "@/lib/leagues";
import { LocalTime } from "./local-time";

/** How old real odds are, and which leagues couldn't be loaded. */
export async function DataStatus() {
  const provider = await getRequestProvider();
  const status = await provider.status?.().catch(() => null);
  if (!status) return <>Odds are unavailable right now.</>;
  return (
    <>
      {status.updatedAt ? <>Odds from <LocalTime iso={status.updatedAt} />. Updated daily.</> : <>No upcoming odds right now.</>}
      {status.failed.length ? <span className="text-warn"> Couldn&apos;t load {status.failed.map((l) => LEAGUES[l].label).join(", ")}.</span> : null}
    </>
  );
}
