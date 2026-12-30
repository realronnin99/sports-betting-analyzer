"use client";

import { useMemo, useState } from "react";
import { DAY_GROUPS, dayGroup } from "@/lib/days";
import { splitByFollowed, type TeamRef } from "@/lib/follows";
import { normalize } from "@/lib/team-names";
import { useFollowedKeys } from "./followed-games";
import { useTimeZone } from "./local-time";
import { Empty } from "./ui";

const PAGE = 10;

export interface BrowseItem {
  id: string;
  startsAt: string;
  teams: TeamRef[];
  /** Full team names, for the search. */
  names: string;
  card: React.ReactNode;
}

/** Games by day, a page at a time, with a team search. Followed teams come first. */
export function GameBrowser({ items, now, wide = false }: { items: BrowseItem[]; now: number; wide?: boolean }) {
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const keys = useFollowedKeys();
  const timeZone = useTimeZone();
  const q = normalize(query);
  const [mine, rest] = useMemo(() => splitByFollowed(items.filter((i) => !q || ` ${normalize(`${i.names} ${i.teams.map((t) => t.abbr).join(" ")}`)}`.includes(` ${q}`)), keys, (i) => i.teams), [items, keys, q]);
  const total = mine.length + rest.length;
  const shownRest = rest.slice(0, Math.max(0, limit - mine.length));
  const groups = [
    { title: "Your teams", list: mine.slice(0, limit) },
    ...DAY_GROUPS.map((title) => ({ title, list: shownRest.filter((i) => dayGroup(i.startsAt, now, timeZone) === title) })),
  ].filter((g) => g.list.length);
  return (
    <>
      <input type="search" aria-label="Search teams or fighters" placeholder="Search teams or fighters" className="field mb-5" value={query} autoComplete="off" autoCorrect="off" spellCheck={false}
        onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} />
      <p role="status" className="sr-only">{q ? `${total} ${total === 1 ? "game" : "games"} found` : ""}</p>
      {groups.map(({ title, list }) => (
        <section key={title} className="mb-8 last-of-type:mb-0">
          <h2 className="mb-3 text-lg font-semibold">{title}</h2>
          <div className={`enter grid gap-4 ${wide ? "" : "md:grid-cols-2"}`}>{list.map((i) => <div key={i.id} className="grid min-w-0">{i.card}</div>)}</div>
        </section>
      ))}
      {total ? null : <Empty title="No games match">Try another name or league.</Empty>}
      {total > limit ? <button type="button" className="btn mt-5 w-full" onClick={() => setLimit(limit + PAGE)}>Show more ({total - limit} left)</button> : null}
    </>
  );
}
