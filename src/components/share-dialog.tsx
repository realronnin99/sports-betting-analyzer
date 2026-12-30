"use client";

import { FILE_NAME } from "@/lib/brand";
import { Download, Link2, Share, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { betCard, drawCard, PERIODS, resultsCard, settledCard, type Period } from "@/lib/share-card";
import { formatAmerican } from "@/lib/odds";
import { canTail, shareHref } from "@/lib/shared-bet";
import type { Bet } from "@/lib/types";

/** Previews a picture of one bet, or of overall results, then shares or saves it. */
export function ShareDialog({ bet, bets, week, onClose }: { bet: Bet | null; bets: Bet[]; /** Names the week `bets` settled in, in place of choosing a period. */ week?: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [showMoney, setShowMoney] = useState(false);
  const [period, setPeriod] = useState<Period>("month");
  const [error, setError] = useState("");
  const card = useMemo(() => (bet ? betCard(bet, showMoney) : week ? settledCard(bets, week, showMoney) : resultsCard(bets, period, showMoney, new Date())), [bet, bets, week, period, showMoney]);
  const [picture, setPicture] = useState<{ card: typeof card; file: File; url: string } | null>(null);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  useEffect(() => {
    if (!card) return;
    let url = "";
    let current = true;
    drawCard(card, window.location.host).then((blob) => {
      if (!current) return;
      url = URL.createObjectURL(blob);
      setPicture({ card, file: new File([blob], `${FILE_NAME}.png`, { type: "image/png" }), url });
    }).catch(() => { if (current) setError("This browser couldn't make the picture."); });
    return () => { current = false; if (url) URL.revokeObjectURL(url); };
  }, [card]);

  // The phone share menu can also save the picture; most computers can only download it.
  const canShare = Boolean(picture && navigator.canShare?.({ files: [picture.file] }));
  const share = async () => {
    try {
      await navigator.share({ files: [picture!.file] });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setError("Sharing didn't work. Hold down on the picture to save it instead.");
    }
  };
  const [now] = useState(() => Date.now());
  const [copied, setCopied] = useState(false);
  const link = bet && canTail(bet, now) ? shareHref(bet) : null;
  const sendLink = async () => {
    const url = `${window.location.origin}${link}`;
    const text = `${bet!.selection} ${formatAmerican(bet!.odds)}`;
    setError("");
    try {
      // Phones have a share menu worth using. On computers a copied link is quicker.
      if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ text, url });
      else {
        await navigator.clipboard.writeText(`${text}\n${url}`);
        setCopied(true);
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setError("Couldn't share the link. Try again.");
    }
  };
  // Until a change is drawn, the old picture may still show amounts that were just turned off.
  const ready = card && picture?.card === card;

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="share-title"
      className="m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-sm overflow-y-auto rounded-2xl border border-line bg-card p-5 text-ink">
      <div className="flex items-center justify-between">
        <h2 id="share-title" className="text-lg font-semibold">{bet ? "Share this bet" : week ? "Share your week" : "Share your results"}</h2>
        <button type="button" aria-label="Close" className="-mr-2 flex size-11 cursor-pointer items-center justify-center text-muted hover:text-ink" onClick={() => dialog.current?.close()}><X className="size-5" /></button>
      </div>
      {bet || week ? null : (
        <div role="group" aria-label="Period" className="mt-3 grid grid-cols-2 rounded-xl border border-line p-1">
          {(Object.keys(PERIODS) as Period[]).map((p) => (
            <button key={p} type="button" aria-pressed={period === p} onClick={() => setPeriod(p)}
              className={`min-h-11 cursor-pointer rounded-lg text-sm font-medium ${period === p ? "bg-accent-soft text-accent" : "text-muted hover:text-ink"}`}>{PERIODS[p]}</button>
          ))}
        </div>
      )}
      <div className="mx-auto mt-4 flex aspect-[4/5] w-full max-w-64 items-center justify-center overflow-hidden rounded-xl border border-line bg-page">
        {card && picture ? (
          // eslint-disable-next-line @next/next/no-img-element -- made on this device
          <img src={picture.url} alt={`${card.title}, ${card.big.text}`} className={`size-full ${ready ? "" : "opacity-40"}`} />
        ) : <p className="px-6 text-center text-sm text-muted">{card ? "Making the picture…" : "No bets have settled this month."}</p>}
      </div>
      <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-3 text-sm">
        <input type="checkbox" className="size-5 accent-accent" checked={showMoney} onChange={(e) => setShowMoney(e.target.checked)} />
        Show dollar amounts
      </label>
      {error ? <p role="alert" className="mt-2 text-sm text-loss">{error}</p> : null}
      <div className="mt-3 grid gap-3">
        {canShare ? <button type="button" className="btn btn-primary" disabled={!ready} onClick={share}><Share className="size-4" aria-hidden="true" />{link ? "Share picture" : "Share"}</button> : null}
        {ready && !canShare ? <a href={picture.url} download={`${FILE_NAME}.png`} className="btn btn-primary"><Download className="size-4" aria-hidden="true" />Save picture</a> : null}
      </div>
      {link ? (
        <div className="mt-4 border-t border-line pt-4">
          <button type="button" className="btn w-full" onClick={sendLink}><Link2 className="size-4 text-accent" aria-hidden="true" />{copied ? "Link copied" : "Send as a link"}</button>
          <p className="mt-2 text-sm text-muted">Friends can check the price and add it to their own bets. Your stake is never included.</p>
          <p role="status" className="sr-only">{copied ? "Link copied" : ""}</p>
        </div>
      ) : null}
    </dialog>
  );
}
