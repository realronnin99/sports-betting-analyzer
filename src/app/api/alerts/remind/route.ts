import { connection } from "next/server";
import { canAlert, sendReminders } from "@/lib/data/alerts";

/** Runs on the schedule in vercel.json, before afternoon and evening games. Each pick is mentioned once, so it's safe for anyone to call.
 * Its hours differ from /api/alerts/send, because both save to the same devices. */
export async function GET() {
  await connection();
  if (!canAlert()) return Response.json({ error: "Alerts aren't available" }, { status: 503 });
  try {
    return Response.json({ told: await sendReminders(Date.now()) });
  } catch (e) {
    console.error(e instanceof Error ? e.message : "Reminders failed");
    return Response.json({ error: "Reminders couldn't be sent" }, { status: 502 });
  }
}
