"use client";

import { Check, Palette, X } from "lucide-react";
import { useRef, useSyncExternalStore } from "react";
import { THEME_KEY, THEMES, type ThemeId } from "@/lib/themes";

const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const current = (): ThemeId => THEMES.find((t) => t.id === document.documentElement.dataset.theme)?.id ?? "emerald";

function choose(id: ThemeId) {
  const root = document.documentElement;
  if (id === "emerald") delete root.dataset.theme;
  else root.dataset.theme = id;
  try {
    localStorage.setItem(THEME_KEY, id);
  } catch { /* storage blocked: keep it for this visit */ }
  listeners.forEach((l) => l());
}

export function ThemeButton() {
  const dialog = useRef<HTMLDialogElement>(null);
  const theme = useSyncExternalStore<ThemeId | null>(subscribe, current, () => null);
  return (
    <>
      <button type="button" className="btn shrink-0" onClick={() => dialog.current?.showModal()}><Palette className="size-4 text-accent" aria-hidden="true" />Colors</button>
      <dialog ref={dialog} aria-labelledby="theme-title" className="m-auto w-[calc(100%-1.5rem)] max-w-sm rounded-2xl border border-line bg-card p-5 text-ink" onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
        <div className="mb-3 flex items-center justify-between">
          <h2 id="theme-title" className="text-lg font-semibold">Colors</h2>
          <button type="button" aria-label="Close" className="-mr-2 flex size-11 cursor-pointer items-center justify-center text-muted hover:text-ink" onClick={() => dialog.current?.close()}><X className="size-5" /></button>
        </div>
        <div role="radiogroup" aria-labelledby="theme-title" className="grid gap-2">
          {THEMES.map((t) => (
            <label key={t.id} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-line px-3 has-checked:border-accent has-checked:bg-accent-soft has-focus-visible:outline-2 has-focus-visible:outline-accent">
              <input type="radio" name="theme" className="sr-only" checked={theme === t.id} onChange={() => choose(t.id)} />
              <span aria-hidden="true" className="flex h-8 w-14 overflow-hidden rounded-lg border border-line">{t.swatch.map((c) => <span key={c} className="flex-1" style={{ backgroundColor: c }} />)}</span>
              <span className="flex-1 font-medium">{t.name}</span>
              {theme === t.id ? <Check className="size-5 text-accent" aria-hidden="true" /> : null}
            </label>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted">Saved on this device. Wins stay green and losses stay red in every theme.</p>
      </dialog>
    </>
  );
}
