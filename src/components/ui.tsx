import Link from "next/link";
import { LinkHint } from "./link-hint";
import { TabStrip } from "./tab-strip";
import { LEAGUE_LIST } from "@/lib/leagues";
import type { ProbabilityEstimate, Range } from "@/lib/model/game";
import type { LeagueId } from "@/lib/types";
import { chance, pct } from "@/lib/format";

export function PageHeader({ title, action, children }: { title: string; action?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="enter mb-5">
      <div className="flex items-center justify-between gap-4"><h1 className="text-3xl font-bold tracking-tight">{title}</h1>{action}</div>
      {children ? <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted">{children}</p> : null}
    </header>
  );
}

export function Section({ title, note, action, children }: { title: string; note?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="enter mt-8">
      <div className="mb-3 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">{title}</h2>
          {note ? <p className="mt-0.5 max-w-2xl text-sm text-muted">{note}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function MoreLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="-my-2 flex min-h-11 shrink-0 items-center text-sm font-medium text-accent hover:underline">
      {children}
    </Link>
  );
}

export function Stat({ label, value, detail, tone }: { label: string; value: string; detail?: string; tone?: "gain" | "loss" }) {
  return (
    <div className="card p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className={`mt-1 text-2xl font-semibold ${tone === "gain" ? "text-gain" : tone === "loss" ? "text-loss" : ""}`}>{value}</p>
      {detail ? <p className="mt-1 text-xs leading-relaxed text-muted">{detail}</p> : null}
    </div>
  );
}

export function LeagueTag({ league }: { league: LeagueId }) {
  const info = LEAGUE_LIST.find((l) => l.id === league)!;
  return <span className="rounded bg-raised px-1.5 py-0.5 text-xs font-medium text-muted">{info.label}</span>;
}

export function LeagueTabs({ base, current, extra = "", all = true, leagues = LEAGUE_LIST }: { base: string; current?: LeagueId; extra?: string; all?: boolean; leagues?: typeof LEAGUE_LIST }) {
  const tabs = [...(all ? [{ id: undefined, label: "All" }] : []), ...leagues];
  return (
    <TabStrip label="Filter by league" current={current}>
      {tabs.map((t) => {
        const query = new URLSearchParams(extra);
        if (t.id) query.set("league", t.id);
        const active = t.id === current;
        return (
          <Link
            key={t.label}
            href={query.size ? `${base}?${query}` : base}
            aria-current={active ? "true" : undefined}
            className={`relative flex min-h-11 shrink-0 items-center rounded-full border transition active:scale-95 px-3.5 text-sm font-medium ${
              active ? "border-accent bg-accent-soft text-accent" : "border-line bg-card text-muted hover:text-ink"
            }`}
          >
            {t.label}<LinkHint />
          </Link>
        );
      })}
    </TabStrip>
  );
}

/** A point estimate drawn on top of its 80% range, with an optional market marker. */
export function RangeBar({ range, point, min, max, marker, format, label }: {
  range: Range;
  point: number;
  min: number;
  max: number;
  marker?: { value: number; label: string };
  format: (x: number) => string;
  label: string;
}) {
  const at = (x: number) => Math.min(100, Math.max(0, ((x - min) / (max - min)) * 100));
  return (
    <div>
      <div
        role="img"
        aria-label={`${label}: estimate ${format(point)}, 80% range ${format(range.lo)} to ${format(range.hi)}${marker ? `, ${marker.label} ${format(marker.value)}` : ""}`}
        className="relative h-6"
      >
        <div className="absolute inset-x-0 top-2.5 h-1 rounded-full bg-raised" />
        <div className="absolute top-1.5 h-3 rounded-full bg-accent/40" style={{ left: `${at(range.lo)}%`, width: `${at(range.hi) - at(range.lo)}%` }} />
        {marker ? <div className="absolute top-0 h-6 w-0.5 -translate-x-1/2 bg-ink" style={{ left: `${at(marker.value)}%` }} /> : null}
        <div className="absolute top-1.5 size-3 -translate-x-1/2 rounded-full bg-accent ring-2 ring-card" style={{ left: `${at(point)}%` }} />
      </div>
      <div className="flex flex-wrap justify-between gap-x-4 text-xs text-muted">
        <span>80% range {format(range.lo)} to {format(range.hi)}</span>
        {marker ? <span><span aria-hidden="true" className="mr-1.5 inline-block h-3 w-0.5 bg-ink align-[-2px]" />{marker.label} {format(marker.value)}</span> : null}
      </div>
    </div>
  );
}

/** Never show a model probability without its range. `counted` is for shares of past games, which can truly be 100%. */
export function Probability({ value, counted = false }: { value: ProbabilityEstimate; counted?: boolean }) {
  const show = counted ? pct : chance;
  return (
    <span className="tabular-nums">
      {show(value.p)} <span className="text-xs text-muted">({show(value.lo)}–{show(value.hi)})</span>
    </span>
  );
}

/** `isPage` when this is all there is, so the title becomes the page's heading. */
export function Empty({ title, isPage = false, children }: { title: string; isPage?: boolean; children?: React.ReactNode }) {
  const Title = isPage ? "h1" : "p";
  return (
    <div className="card px-6 py-10 text-center">
      <Title className="font-medium">{title}</Title>
      {children ? <div className="mt-1 text-sm text-muted">{children}</div> : null}
    </div>
  );
}

export function Loading() {
  return (
    <div role="status" className="grid animate-pulse gap-4 md:grid-cols-2">
      <span className="sr-only">Loading</span>
      {Array.from({ length: 4 }, (_, i) => <div key={i} className="card h-36" />)}
    </div>
  );
}
