import { getRequestProvider } from "@/lib/data/request";
import { parseLeague } from "@/lib/leagues";

/** A league's latest pregame prices, for start times and closing prices. The bets themselves never leave the browser. */
export async function GET(request: Request) {
  const league = parseLeague(new URL(request.url).searchParams.get("league"));
  const provider = await getRequestProvider();
  if (!league || !provider.pregamePrices) return Response.json({ error: "Not available" }, { status: 404 });
  try {
    return Response.json({ games: await provider.pregamePrices(league) });
  } catch (e) {
    console.error(e instanceof Error ? e.message : "Prices request failed");
    return Response.json({ error: "Prices couldn't be loaded" }, { status: 502 });
  }
}
