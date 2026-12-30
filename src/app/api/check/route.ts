import { checkPicks } from "@/lib/data/check";
import { getRequestProvider } from "@/lib/data/request";
import { readPicks } from "@/lib/slip-check";

/** Looks up today's prices for the picks on a slip. Nothing is stored. */
export async function POST(request: Request) {
  if (Number(request.headers.get("content-length")) > 20_000) return Response.json({ error: "Too large" }, { status: 413 });
  const body = (await request.json().catch(() => null)) as { picks?: unknown } | null;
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
