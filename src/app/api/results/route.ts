import { addressOf, isFlooding, tooMany } from "@/lib/data/guard";
import { getRequestProvider } from "@/lib/data/request";
import { parseLeague } from "@/lib/leagues";

/** Finished games for settling tracked bets. The bets themselves never leave the browser. */
export async function GET(request: Request) {
  if (isFlooding(`results ${addressOf(request)}`, 90)) return tooMany();
  const query = new URL(request.url).searchParams;
  const league = parseLeague(query.get("league"));
  const provider = await getRequestProvider();
  if (!league || !provider.results || !provider.info.hasProps) return Response.json({ error: "Not available" }, { status: 404 });
  try {
    return Response.json({ games: await provider.results(league, query.get("day") ?? "") });
  } catch (e) {
    console.error(e instanceof Error ? e.message : "Results request failed");
    return Response.json({ error: "Results couldn't be loaded" }, { status: 502 });
  }
}
