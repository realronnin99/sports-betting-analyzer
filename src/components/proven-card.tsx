"use client";

import { Lock, Share } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { saveMyRecord, useMyRecord } from "@/lib/bet-store";
import { formatAmerican } from "@/lib/odds";
import { isLockable, MAX_NAME, type MyRecord, type ProvenRecord } from "@/lib/proven";
import type { Bet } from "@/lib/types";
import { summarizeRecord } from "@/lib/value";
import { signed } from "@/lib/format";
import { Section } from "./ui";

const OFFLINE = "Records can't be reached right now. Try again in a minute.";

async function call<T>(method: "GET" | "POST" | "PUT" | "DELETE", mine: Pick<MyRecord, "id" | "key"> | null, body?: unknown): Promise<{ ok: T } | { error: string; status: number }> {
  try {
    const response = await fetch("/api/record", {
      method, headers: { ...(mine ? { "x-record-id": mine.id, "x-record-key": mine.key } : {}), ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(40_000),
    });
    const data = (await response.json()) as T & { error?: string };
    return response.ok ? { ok: data } : { error: data.error ?? OFFLINE, status: response.status };
  } catch {
    return { error: OFFLINE, status: 0 };
  }
}

/** Starts and manages a record whose picks are locked by the server before their games. */
export function ProvenCard({ bets }: { bets: Bet[] }) {
  const saved = useMyRecord();
  const mine = saved?.id ? saved : null;
  const id = mine?.id;
  const [record, setRecord] = useState<{ id: string; data: ProvenRecord } | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [now] = useState(() => Date.now());

  useEffect(() => {
    if (!id) return;
    let current = true;
    call<ProvenRecord>("GET", { id, key: "" }).then((r) => {
      if (!current) return;
      if ("ok" in r) setRecord({ id, data: r.ok });
      else if (r.status === 404) {
        saveMyRecord(null);
        setError("Your proven record was deleted, so you can start a new one.");
      } else setError(r.error);
    });
    return () => { current = false; };
  }, [id]);

  // Opened from a reminder, after the page has loaded far enough to have this section.
  useEffect(() => { if (window.location.hash === "#proven") document.getElementById("proven")?.scrollIntoView(); }, []);

  const run = async (what: string, task: () => Promise<void>) => {
    setBusy(what);
    setError("");
    setMessage("");
    await task();
    setBusy("");
  };
  const start = () => run("start", async () => {
    const r = await call<{ id: string; key: string }>("POST", null, { name });
    if ("error" in r) setError(r.error);
    else if (!saveMyRecord({ id: r.ok.id, key: r.ok.key })) setError("This browser refused to save your record.");
  });
  const lock = (bet: Bet) => run(bet.id, async () => {
    const r = await call<{ pick: Bet }>("PUT", mine, { id: bet.id, odds: bet.odds, league: bet.league, market: bet.market, event: bet.event, selection: bet.selection });
    if ("error" in r) return setError(`${bet.selection}: ${r.error}`);
    setMessage(`Locked ${bet.selection}.`);
    setRecord((old) => old && { ...old, data: { ...old.data, picks: [r.ok.pick, ...old.data.picks.filter((p) => p.id !== r.ok.pick.id)] } });
  });
  const share = async () => {
    const url = `${window.location.origin}/record/${id}`;
    try {
      if (navigator.share) await navigator.share({ url });
      else {
        await navigator.clipboard.writeText(url);
        setMessage("Link copied.");
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setError("Couldn't share. Open your record and copy its address instead.");
    }
  };
  const remove = () => {
    if (!window.confirm("Delete your proven record for everyone? Its picks can't be recovered. Your own bets stay.")) return;
    void run("delete", async () => {
      const r = await call("DELETE", mine);
      if ("error" in r) setError(r.error);
      else saveMyRecord(null);
    });
  };

  const data = record?.id === id ? record?.data : undefined;
  const s = data && summarizeRecord(data.picks, now);
  const locked = new Set(data?.picks.map((p) => p.id));
  const waiting = bets.filter((b) => isLockable(b, now) && !locked.has(b.id));
  return (
    <div id="proven" className="scroll-mt-16"><Section title="Proven record" note="Lock picks before the game so nobody can say you made them up.">
      <div className="card grid gap-4 p-4">
        {!mine ? (
          <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); void start(); }}>
            <p className="text-sm text-muted">You get a page to share with friends. It shows your picks, odds and results, never how much you bet. Picks can&apos;t be edited or removed one by one.</p>
            <label className="grid gap-1.5 text-sm"><span className="text-muted">Name to show (a nickname is fine)</span>
              <input className="field" value={name} maxLength={MAX_NAME} autoComplete="off" onChange={(e) => setName(e.target.value)} /></label>
            <button type="submit" className="btn btn-primary" disabled={!name.trim() || busy !== ""}>{busy ? "Starting…" : "Start my record"}</button>
          </form>
        ) : data && s ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0"><p className="font-semibold break-words">{data.name}</p><p className="mt-0.5 text-sm text-muted tabular-nums">{s.won + s.lost + s.push ? `${s.won}-${s.lost}${s.push ? `-${s.push}` : ""}, ${signed(s.profit, 2)} units` : "No results yet"}, {data.picks.length} locked</p></div>
              <div className="flex flex-wrap gap-2"><Link href={`/record/${id}`} className="btn">Open</Link><button type="button" className="btn btn-primary" onClick={share}><Share className="size-4" aria-hidden="true" />Share link</button></div>
            </div>
            {waiting.length ? (
              <ul aria-label="Bets you can lock" className="divide-y divide-line border-y border-line">
                {waiting.map((b) => (
                  <li key={b.id} className="flex items-center justify-between gap-4 py-2.5">
                    <p className="min-w-0 text-sm break-words"><span className="font-medium">{b.selection}</span> <span className="tabular-nums">{formatAmerican(b.odds)}</span><span className="mt-0.5 block text-xs text-muted">{b.event}</span></p>
                    <button type="button" className="btn shrink-0" aria-label={`Lock ${b.selection}`} disabled={busy !== ""} onClick={() => void lock(b)}><Lock className="size-4" aria-hidden="true" />{busy === b.id ? "Locking…" : "Lock"}</button>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">Add a bet before its game starts and it appears here, ready to lock. Parlays, fights, college basketball and the WNBA can&apos;t be locked.</p>}
            <button type="button" className="btn justify-self-start text-loss!" disabled={busy !== ""} onClick={remove}>Delete record</button>
          </>
        ) : error ? null : <p role="status" className="text-sm text-muted">Loading your record…</p>}
        {error ? <p role="alert" className="text-sm text-loss">{error}</p> : null}
        <p role="status" className="text-sm text-accent empty:hidden">{message}</p>
      </div>
    </Section></div>
  );
}
