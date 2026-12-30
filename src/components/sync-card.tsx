"use client";

import { Copy, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { useSyncCode } from "@/lib/bet-store";
import { deleteSynced, joinSync, leaveSync, startSync, syncNow, useSyncState, watchSync } from "@/lib/sync";
import { Section } from "./ui";

/** Keeps bets in step on every page; draws nothing. */
export function SyncAgent() {
  const code = useSyncCode();
  useEffect(() => (code ? watchSync() : undefined), [code]);
  return null;
}

export function SyncCard() {
  const code = useSyncCode();
  const state = useSyncState();
  const [joining, setJoining] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState("");

  const run = async (task: () => Promise<string | null>) => {
    setBusy(true);
    setError("");
    const problem = await task();
    setBusy(false);
    if (problem) setError(problem);
    return !problem;
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code!);
      setCopied("Copied.");
    } catch {
      setCopied("Couldn't copy. Hold down on the code to copy it.");
    }
  };

  return (
    <Section title="Sync between devices" note="See the same bets on your phone and iPad. No account needed.">
      <div className="card grid gap-4 p-4">
        {code ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p role="status" className="text-sm">
                {state.status === "syncing" ? "Syncing…" : state.status === "error" ? <span className="text-warn">{state.message}</span> : state.at ? <span className="text-accent">Up to date as of {new Date(state.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span> : "Sync is on"}
              </p>
              <button type="button" className="btn" disabled={state.status === "syncing"} onClick={() => void syncNow()}><RefreshCw className="size-4" aria-hidden="true" />Sync now</button>
            </div>
            {shown ? (
              <div className="rounded-lg bg-raised p-4">
                <p className="text-sm text-muted">Your sync code</p>
                <p className="mt-1 font-mono text-lg leading-relaxed tracking-wide break-words select-all">{code}</p>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <button type="button" className="btn" onClick={copy}><Copy className="size-4" aria-hidden="true" />Copy code</button>
                  <span role="status" className="text-sm text-muted">{copied}</span>
                </div>
                <p className="mt-3 text-sm text-muted">On your other device, open this page, choose &ldquo;I have a code&rdquo; and enter it. Treat it like a password: anyone with it can see and change your bets, and it can&apos;t be recovered if every device loses it.</p>
              </div>
            ) : null}
            <div className="flex flex-wrap gap-3">
              <button type="button" className="btn" aria-expanded={shown} onClick={() => { setShown(!shown); setCopied(""); }}>{shown ? "Hide code" : "Show code"}</button>
              <button type="button" className="btn" onClick={() => { if (window.confirm("Stop syncing on this device? Your bets stay here, but make sure you've saved the code if you want to come back.")) { leaveSync(); setShown(false); } }}>Turn off here</button>
              <button type="button" className="btn text-loss!" disabled={busy} onClick={() => { if (window.confirm("Delete the synced copy and turn sync off everywhere? Bets already on each device stay there.")) void run(deleteSynced); }}>Delete synced copy</button>
            </div>
          </>
        ) : joining ? (
          <form className="grid gap-3" onSubmit={async (e) => { e.preventDefault(); if (await run(() => joinSync(text))) { setJoining(false); setText(""); } }}>
            <label className="grid gap-1.5 text-sm"><span className="text-muted">Sync code from your other device</span>
              <input className="field font-mono" value={text} onChange={(e) => setText(e.target.value)} placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} maxLength={60} /></label>
            <p className="text-sm text-muted">Bets on this device are combined with the synced ones.</p>
            <div className="flex flex-wrap gap-3">
              <button type="submit" className="btn btn-primary" disabled={busy || !text.trim()}>{busy ? "Connecting…" : "Connect"}</button>
              <button type="button" className="btn" onClick={() => { setJoining(false); setError(""); }}>Cancel</button>
            </div>
          </form>
        ) : (
          <>
            {state.status === "error" ? <p role="status" className="text-sm text-warn">{state.message}</p> : null}
            <p className="text-sm text-muted">Bets are locked on your device before they&apos;re stored, so nobody else can read them, including whoever runs this site.</p>
            <div className="flex flex-wrap gap-3">
              <button type="button" className="btn btn-primary" disabled={busy} onClick={async () => { if (await run(startSync)) setShown(true); }}>{busy ? "Turning on…" : "Turn on sync"}</button>
              <button type="button" className="btn" disabled={busy} onClick={() => { setJoining(true); setError(""); }}>I have a code</button>
            </div>
          </>
        )}
        {error ? <p role="alert" className="text-sm text-loss">{error}</p> : null}
      </div>
    </Section>
  );
}
