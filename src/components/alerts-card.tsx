"use client";

import { Bell, BellRing } from "lucide-react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { alertStore, canPush, isBlocked, remindStore, setReminders, turnOffAlerts, turnOnAlerts, updateAlerts, type AlertTopics } from "@/lib/alerts-client";
import { subscribe, useBets, useFriends, useMyRecord } from "@/lib/bet-store";
import { APP_NAME } from "@/lib/brand";
import { useMyBooks } from "@/lib/use-books";
import { useWatches } from "@/lib/watch-store";
import { isApple, isInstalled } from "@/lib/device";
import { Section } from "./ui";

export const useIsOn = () => useSyncExternalStore(subscribe, () => alertStore.read() !== null, () => false);

const useReminders = () => useSyncExternalStore(subscribe, remindStore.read, () => true);

/** null while the page is still loading. */
export function useTopics(): AlertTopics | null {
  const [bets, friends, record, reminds, watches, books] = [useBets(), useFriends(), useMyRecord()?.id, useReminders(), useWatches(), useMyBooks()];
  return useMemo(() => bets && friends && watches && books && { bets, friends, record: reminds && record ? record : undefined, watches, books }, [bets, friends, record, reminds, watches, books]);
}

/** Keeps alerts current on every page; draws nothing. */
export function AlertAgent() {
  const isOn = useIsOn();
  const topics = useTopics();
  useEffect(() => {
    if (!isOn || !topics) return;
    // Waits for a run of changes, such as a sync, to finish.
    const timer = setTimeout(() => void updateAlerts(topics), 3_000);
    return () => clearTimeout(timer);
  }, [isOn, topics]);
  return null;
}

type Support = "yes" | "blocked" | "install" | "no";
const support = (): Support => (canPush() ? (isBlocked() ? "blocked" : "yes") : isApple() && !isInstalled() ? "install" : "no");

export const useSupport = () => useSyncExternalStore(subscribe, support, () => null);

const HELP: Record<Exclude<Support, "yes">, string> = {
  blocked: `Notifications are blocked for ${APP_NAME}. Allow them in your phone's or browser's settings, then come back.`,
  install: `On iPhone and iPad, alerts only work from the Home Screen app. Tap Share, then Add to Home Screen, and open ${APP_NAME} from its icon.`,
  no: "This browser can't show alerts. A newer version might.",
};

export const AlertHelp = ({ state }: { state: Exclude<Support, "yes"> }) => HELP[state];

export function AlertsCard() {
  const isOn = useIsOn();
  const topics = useTopics();
  const recordId = useMyRecord()?.id;
  const reminds = useReminders();
  const state = useSupport();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (task: () => Promise<string | null>) => {
    setBusy(true);
    setError("");
    setError((await task()) ?? "");
    setBusy(false);
  };
  if (!state || !topics) return null;
  return (
    <Section title="Notifications" note="For settled bets, friends' picks and prices you're watching.">
      <div className="card grid gap-3 p-4">
        {state === "yes" && isOn && recordId ? (
          <label className="order-1 flex min-h-11 cursor-pointer items-center gap-3 border-t border-line pt-3 text-sm">
            <input type="checkbox" className="size-5 shrink-0 accent-accent" checked={reminds} onChange={(e) => {
              setReminders(e.target.checked);
              // Sent at once, in case the app is closed right after.
              void updateAlerts({ ...topics, record: e.target.checked ? recordId : undefined });
            }} />
            <span>Remind me to lock picks<span className="block text-xs text-muted">Around 10 AM and 4 PM Eastern, only when a game is coming up and its pick isn&apos;t locked.</span></span>
          </label>
        ) : null}
        {state !== "yes" ? <p className="text-sm text-muted">{HELP[state]}</p> : isOn ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm font-medium text-accent"><BellRing className="size-4" aria-hidden="true" />Alerts are on for this device</p>
            <button type="button" className="btn" disabled={busy} onClick={() => void run(turnOffAlerts)}>{busy ? "Turning off…" : "Turn off"}</button>
          </div>
        ) : (
          <>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void run(() => turnOnAlerts(topics))}><Bell className="size-4" aria-hidden="true" />{busy ? "Turning on…" : "Turn on alerts"}</button>
            <p className="text-xs leading-relaxed text-muted">Results arrive the morning after a game. To send them, we store your open picks, who you follow and any prices you&apos;re watching, but never your stakes. Turning alerts off deletes that.</p>
          </>
        )}
        <p role="alert" className="text-sm text-loss empty:hidden">{error}</p>
      </div>
    </Section>
  );
}
