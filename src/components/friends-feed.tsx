"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { followFriend, unfollowFriend, useFriends, useMyRecord } from "@/lib/bet-store";
import { signed } from "@/lib/format";
import { findRecordId, MAX_FRIENDS, type FriendRecord } from "@/lib/friends";
import { formatAmerican } from "@/lib/odds";
import { Leaderboard } from "./leaderboard";
import { LocalTime } from "./local-time";
import { TailButton } from "./tail-button";
import { LeagueTag, Loading, Section } from "./ui";

interface Loaded { records: FriendRecord[]; gone: string[]; failed: string[] }

async function load(ids: string[]): Promise<Loaded> {
  const response = await fetch("/api/friends", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids }), signal: AbortSignal.timeout(40_000) });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

const results = (r: FriendRecord) => (r.won + r.lost + r.push ? `${r.won}-${r.lost}${r.push ? `-${r.push}` : ""}, ${signed(r.profit, 2)} units` : "No results yet");

export function FriendsFeed() {
  const friends = useFriends();
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const mine = useMyRecord()?.id || undefined;
  // Your own record is only for the leaderboard.
  const ids = friends?.length ? [...new Set([...friends.map((f) => f.id), ...(mine ? [mine] : [])])].join(",") : "";
  useEffect(() => {
    if (!ids) return;
    let current = true;
    load(ids.split(",")).then((d) => { if (current) { setData(d); setFailed(false); } }, () => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [ids, attempt]);
  const isListed = useCallback((id: string) => ids.includes(id), [ids]);

  if (!friends) return <Loading />;
  const records = data?.records.filter((r) => isListed(r.id)) ?? [];
  const picks = records.filter((r) => friends.some((f) => f.id === r.id)).flatMap((r) => r.open.map((pick) => ({ r, pick }))).sort((x, y) => x.pick.startsAt!.localeCompare(y.pick.startsAt!));
  return (
    <>
      <AddFriend count={friends.length} />
      {!friends.length ? (
        <section className="card mt-5 p-5 text-sm leading-relaxed">
          <h2 className="font-semibold">How it works</h2>
          <ol className="mt-2 grid list-decimal gap-1.5 pl-5 text-muted">
            <li>Your friend starts a proven record at the bottom of their <Link href="/bets" className="text-accent underline">Bets</Link> page and locks picks there.</li>
            <li>They send you their record&apos;s link, and you paste it above.</li>
            <li>Their picks show up here, with a Tail button under each one.</li>
          </ol>
          <p className="mt-3 text-muted">Only people who have the link can follow a record. Stakes are never shown.</p>
        </section>
      ) : (
        <>
          {data ? <Leaderboard records={records} myId={mine} /> : null}
          <Section title="Open picks" note="Anyone can have a hot streak, so check the price before you tail.">
            {failed ? (
              <div className="card p-5 text-center text-sm"><p>Couldn&apos;t load your friends&apos; picks.</p><button type="button" className="btn mt-3" onClick={() => { setFailed(false); setAttempt(attempt + 1); }}>Try again</button></div>
            ) : !data ? <Loading /> : picks.length ? (
              <ul className="grid gap-3 md:grid-cols-2">
                {picks.map(({ r, pick }) => (
                  <li key={`${r.id}${pick.id}`} className="card flex flex-col p-4">
                    <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm"><Link href={`/record/${r.id}`} className="font-medium break-words hover:text-accent">{r.name}</Link><span className="text-xs text-muted tabular-nums">{results(r)}</span></p>
                    <p className="mt-3 text-lg leading-snug font-semibold break-words">{pick.selection}{pick.market === "Moneyline" ? " to win" : ""} <span className="tabular-nums text-accent">{formatAmerican(pick.odds)}</span></p>
                    <p className="mt-1 mb-4 text-xs leading-relaxed text-muted"><LeagueTag league={pick.league} /> {pick.event} · <LocalTime iso={pick.startsAt!} /></p>
                    <div className="mt-auto grid"><TailButton pick={pick} /></div>
                  </li>
                ))}
              </ul>
            ) : <p className="card p-5 text-center text-sm text-muted">No open picks right now. They show up here as soon as a friend locks one.</p>}
            {data?.failed.length ? <p className="mt-3 text-sm text-warn">Some records couldn&apos;t be loaded. Try again in a minute.</p> : null}
          </Section>
          <Section title="People you follow">
            <ul className="card divide-y divide-line overflow-hidden">
              {friends.map((f) => {
                const r = records.find((x) => x.id === f.id);
                return (
                  <li key={f.id} className="flex items-center justify-between gap-3 px-4 py-2">
                    <div className="min-w-0"><Link href={`/record/${f.id}`} className="font-medium break-words hover:text-accent">{r?.name ?? f.name}</Link><p className="text-xs text-muted tabular-nums">{data?.gone.includes(f.id) ? "This record was deleted" : r ? results(r) : ""}</p></div>
                    <button type="button" className="btn shrink-0" aria-label={`Unfollow ${r?.name ?? f.name}`} onClick={() => unfollowFriend(f.id)}>Unfollow</button>
                  </li>
                );
              })}
            </ul>
          </Section>
        </>
      )}
    </>
  );
}

function AddFriend({ count }: { count: number }) {
  const [text, setText] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = findRecordId(text);
    const say = (words: string, ok = false) => setMessage({ ok, text: words });
    if (!id) return say("That isn't a proven record link. It looks like oddsorbit.app/record/ followed by letters and numbers.");
    if (count >= MAX_FRIENDS) return say(`You can follow up to ${MAX_FRIENDS} people.`);
    setBusy(true);
    try {
      const { records: [r], gone } = await load([id]);
      if (gone.length) say("That record no longer exists.");
      else if (!r) say("Couldn't load that record. Try again in a minute.");
      else if (!followFriend({ id, name: r.name })) say("This browser refused to save that.");
      else { setText(""); say(`Following ${r.name}.`, true); }
    } catch {
      say("Couldn't load that record. Try again in a minute.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form noValidate onSubmit={add} className="card p-4">
      <label className="grid gap-1.5 text-sm"><span className="font-medium">Follow a friend</span>
        <input className="field" placeholder="Paste their record link" value={text} maxLength={500} autoComplete="off" autoCapitalize="off" spellCheck={false} onChange={(e) => setText(e.target.value)} aria-invalid={message && !message.ok ? true : undefined} aria-describedby="friend-message" /></label>
      <p id="friend-message" role="status" className={`mt-2 text-sm empty:hidden ${message?.ok ? "text-accent" : "text-loss"}`}>{message?.text}</p>
      <button type="submit" className="btn btn-primary mt-3 w-full sm:w-auto" disabled={!text.trim() || busy}>{busy ? "Looking…" : "Follow"}</button>
    </form>
  );
}
