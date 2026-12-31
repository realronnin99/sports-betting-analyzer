import { connection } from "next/server";
import { readAddress, readAlertRequest } from "@/lib/alerts";
import { canAlert, publicKey, removeDevice, saveDevice } from "@/lib/data/alerts";
import { addressOf, isFlooding, readJson, tooMany } from "@/lib/data/guard";
import { isTooFast, isTooManyNew } from "@/lib/data/sync-storage";

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

async function handle(request: Request, action: (body: unknown) => Promise<Response>): Promise<Response> {
  if (isFlooding(`alerts ${addressOf(request)}`, 30)) return tooMany();
  if (!canAlert()) return reply({ error: "Alerts aren't available" }, 404);
  try {
    if (await isTooFast(addressOf(request))) return tooMany();
    return await action(request.method === "GET" ? null : await readJson(request, 100_000));
  } catch (e) {
    console.error(e instanceof Error ? e.message : "Alerts failed");
    return reply({ error: "Alerts can't be reached right now. Try again in a minute." }, 502);
  }
}

/** The public half of the key a browser needs to accept notifications from this app. */
export async function GET(request: Request) {
  await connection();
  return handle(request, async () => reply({ key: await publicKey() }));
}

/** Turns alerts on for one device, or updates which bets and friends it wants to hear about. */
export const POST = (request: Request) => handle(request, async (body) => {
  const wanted = readAlertRequest(body);
  if (!wanted) return reply({ error: "Bad request" }, 400);
  const saved = await saveDevice(wanted, Date.now(), async () => !(await isTooManyNew(addressOf(request))));
  if (saved === "full") return reply({ error: "No more devices can be added right now. Try again tomorrow." }, 429);
  return saved === "ok" ? reply({}) : reply({ error: "Your phone's notification service didn't answer. Try again in a minute." }, 502);
});

export const DELETE = (request: Request) => handle(request, async (body) => {
  const address = readAddress(body);
  if (!address) return reply({ error: "Bad request" }, 400);
  await removeDevice(address.endpoint);
  return reply({});
});
