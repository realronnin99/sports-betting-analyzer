import { connection } from "next/server";
import { loadRecord } from "@/lib/data/pick-record";

/**
 * Runs on the schedule in vercel.json, so picks are saved on days nobody visits.
 * It does only what opening the dashboard does, so it's safe for anyone to call.
 */
export async function GET() {
  await connection();
  const record = await loadRecord();
  return record ? Response.json({ picks: record.length }) : Response.json({ error: "The record isn't available" }, { status: 503 });
}
