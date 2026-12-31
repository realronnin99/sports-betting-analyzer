import { connection } from "next/server";
import { canAlert, sendPrices } from "@/lib/data/alerts";

/**
 * Runs on the schedule in vercel.json, through the hours when prices are checked. Each alert is sent once,
 * so it's safe for anyone to call. Its hours differ from the other two alert jobs, which save to the same devices.
 */
export async function GET() {
  await connection();
  if (!canAlert()) return Response.json({ error: "Alerts aren't available" }, { status: 503 });
  try {
    return Response.json({ told: await sendPrices(Date.now()) });
  } catch (e) {
    console.error(e instanceof Error ? e.message : "Price alerts failed");
    return Response.json({ error: "Price alerts couldn't be sent" }, { status: 502 });
  }
}
