import { connection } from "next/server";
import { canAlert, sendResults } from "@/lib/data/alerts";

/** Runs on the schedule in vercel.json, the morning after games. Each result is announced once, so it's safe for anyone to call. */
export async function GET() {
  await connection();
  if (!canAlert()) return Response.json({ error: "Alerts aren't available" }, { status: 503 });
  try {
    return Response.json({ told: await sendResults(Date.now()) });
  } catch (e) {
    console.error(e instanceof Error ? e.message : "Alerts failed");
    return Response.json({ error: "Alerts couldn't be sent" }, { status: 502 });
  }
}
