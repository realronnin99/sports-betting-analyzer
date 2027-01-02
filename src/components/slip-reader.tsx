"use client";

import { Camera } from "lucide-react";
import { useRef, useState } from "react";
import { findShared } from "@/lib/shared-bet";
import { parseSlip, type SlipResult } from "@/lib/slip";

/** Reads a bet slip from a photo or pasted text, all on this device. */
export function SlipReader({ onRead }: { onRead: (result: SlipResult) => void }) {
  const [text, setText] = useState("");
  const [reading, setReading] = useState<number | null>(null);
  const [error, setError] = useState("");
  const photo = useRef<HTMLInputElement>(null);

  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setReading(0);
    try {
      const { readPhoto } = await import("@/lib/read-photo");
      const found = await readPhoto(file, setReading);
      setText(found.text.slice(0, 5000));
      onRead(parseSlip(found.text, found.sparse));
    } catch (cause) {
      console.warn("Photo not read", cause);
      setError("Couldn't read that photo. Try a screenshot instead, or paste the text below.");
    } finally {
      setReading(null);
    }
  };

  return (
    <div className="grid gap-3 rounded-2xl border border-line p-3">
      <button type="button" className="btn btn-primary" disabled={reading !== null} onClick={() => photo.current?.click()}>
        <Camera className="size-4" aria-hidden="true" />{reading === null ? "Choose a photo" : `Reading ${Math.round(reading * 100)}%`}
      </button>
      <input ref={photo} type="file" accept="image/*" className="hidden" aria-label="Photo of a bet slip" onChange={pick} />
      <p className="text-sm text-muted">A screenshot of one bet works best. It&apos;s read on this device and never uploaded.</p>
      {error ? <p role="alert" className="text-sm text-loss">{error}</p> : null}
      <label className="grid gap-1.5 text-sm">
        <span className="text-muted">Or paste the slip&apos;s text, or a bet a friend sent</span>
        <textarea className="field h-32 resize-y py-2" value={text} maxLength={5000} onChange={(e) => setText(e.target.value)} placeholder="Paste here" />
      </label>
      <button type="button" className="btn" disabled={!text.trim() || reading !== null} onClick={() => onRead(findShared(text) ?? parseSlip(text))}>Fill in the form</button>
    </div>
  );
}

/** Any words can pass for a selection, so a real slip needs a game, a price or a stake. */
export const isSlip = (r: SlipResult) => r.missing.length < 5 && (r.event !== undefined || r.odds !== undefined || r.stake !== undefined);

export function SlipReview({ result }: { result: SlipResult | null }) {
  return (
    <div role="status" className="empty:hidden">
      {result ? (
        <div className="rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">
          <p>{isSlip(result) ? "Check that every field was read correctly." : "Couldn't read a bet in that text. You can fill in the form yourself."}</p>
          {isSlip(result) ? [...(result.missing.length ? [`Not found: ${result.missing.join(", ")}.`] : []), ...result.notes].map((l) => <p key={l} className="mt-1">{l}</p>) : null}
        </div>
      ) : null}
    </div>
  );
}
