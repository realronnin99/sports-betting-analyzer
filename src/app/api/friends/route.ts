import { addressOf, isFlooding, readJson, tooMany } from "@/lib/data/guard";
import { canProve, loadProven } from "@/lib/data/proven";
import { isOpen, MAX_FRIENDS, tallySince, type FriendRecord } from "@/lib/friends";
import { isRecordId } from "@/lib/proven";
import { summarizeRecord } from "@/lib/value";

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** The open picks of several proven records at once. Who asked, and for which ones, isn't stored. */
export async function POST(request: Request) {
  if (isFlooding(`friends ${addressOf(request)}`, 20)) return tooMany();
  if (!canProve()) return reply({ error: "Records aren't available" }, 404);
  const body = (await readJson(request, 2_000)) as { ids?: unknown } | null;
  // One more than the limit, for the person's own record on the leaderboard.
  const ids = Array.isArray(body?.ids) ? [...new Set(body.ids)] : [];
  if (!ids.length || ids.length > MAX_FRIENDS + 1 || !ids.every(isRecordId)) return reply({ error: "Bad request" }, 400);
  const now = Date.now();
  const records: FriendRecord[] = [];
  const [gone, failed]: [string[], string[]] = [[], []];
  await Promise.all(ids.map(async (id) => {
    try {
      const record = await loadProven(id, now);
      if (!record) return void gone.push(id);
      const { won, lost, push, profit } = summarizeRecord(record.picks, now);
      records.push({ id, name: record.name, won, lost, push, profit, recent: { week: tallySince(record.picks, now, 7), month: tallySince(record.picks, now, 30) }, open: record.picks.filter((p) => isOpen(p, now)).sort((x, y) => x.startsAt!.localeCompare(y.startsAt!)) });
    } catch (e) {
      console.error(e instanceof Error ? e.message : "Record failed");
      failed.push(id);
    }
  }));
  return reply({ records, gone, failed });
}
