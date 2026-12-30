import { addressOf, isFlooding, readJson, tooMany } from "@/lib/data/guard";
import { checkPicks } from "@/lib/data/check";
import { getRequestProvider } from "@/lib/data/request";
import { readPicks } from "@/lib/slip-check";

/** Looks up today's prices for the picks on a slip. Nothing is stored. */
export async function POST(request: Request) {
  if (isFlooding(`check ${addressOf(request)}`, 30)) return tooMany();
  const body = (await readJson(request, 20_000)) as { picks?: unknown } | null;
  const picks = readPicks(body?.picks);
  if (!picks) return Response.json({ error: "Bad request" }, { status: 400 });
  try {
    const provider = await getRequestProvider();
    return Response.json({ prices: await checkPicks(provider, picks, Date.now()) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error(e instanceof Error ? e.message : "Slip check failed");
    return Response.json({ error: "Prices couldn't be loaded" }, { status: 502 });
  }
}
