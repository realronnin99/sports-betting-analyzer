import type { Injury, InjuryReport } from "@/lib/injuries";
import { concerns, injuryLabel } from "@/lib/injuries";
import type { Game } from "@/lib/types";
import { teamColors } from "@/lib/team-colors";
import { LocalTime } from "./local-time";
import { TeamBadge } from "./team";
import { Section } from "./ui";

const SHOWN = 5;

export function InjurySource() {
  return <>Official team reports, collected by <a href="https://github.com/nflverse/nflverse-data" target="_blank" rel="noreferrer" className="underline underline-offset-2">nflverse</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer" className="underline underline-offset-2">CC BY 4.0</a>)</>;
}

/** Red for a player ruled out, amber for one in doubt, plain for practice news. */
export const injuryTone = ({ status }: Pick<Injury, "status">) => (status === "Out" ? "text-loss" : status ? "text-warn" : "text-muted");

/** Who may miss an NFL game. `report` is null when it couldn't be loaded. */
export function InjuryReportCard({ game, report }: { game: Game; report: InjuryReport | null }) {
  return (
    <Section title="Injury report" note={report ? "Teams usually rule players out or questionable a day or two before the game. Until then, this shows who missed practice." : undefined}>
      {report ? (
        <>
          <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
            {[game.away, game.home].map((team) => {
              const reported = report.teams[team.abbr];
              const list = concerns(reported ?? []);
              return (
                <div key={team.id} className="card overflow-hidden">
                  <h3 className="flex items-center gap-3 px-4 py-3 font-medium"><TeamBadge abbr={team.abbr} colors={teamColors(team)} />{team.name}</h3>
                  {list.length ? <List items={list.slice(0, SHOWN)} /> : <p className="border-t border-line px-4 py-4 text-sm text-muted">{reported ? "Nobody is ruled out, in doubt or missing practice." : "No report yet this week."}</p>}
                  {list.length > SHOWN ? (
                    <details className="border-t border-line">
                      <summary className="flex min-h-12 cursor-pointer items-center px-4 text-sm font-medium text-accent">{list.length - SHOWN} more</summary>
                      <List items={list.slice(SHOWN)} />
                    </details>
                  ) : null}
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted">{report.updatedAt ? <>Updated <LocalTime iso={report.updatedAt} />, once a day. </> : null}Late changes and players on injured reserve aren&apos;t included. <InjurySource />.</p>
        </>
      ) : <p className="card p-4 text-sm text-muted">The injury report couldn&apos;t be loaded right now. Try again in a few minutes.</p>}
    </Section>
  );
}

function List({ items }: { items: Injury[] }) {
  return (
    <ul className="divide-y divide-line border-t border-line">
      {items.map((i) => (
        <li key={`${i.player}${i.position}`} className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm">
          <span className="min-w-0 break-words"><span className="font-medium">{i.player}</span> <span className="text-muted">{[i.position, i.reason].filter(Boolean).join(" · ")}</span></span>
          <span className={`shrink-0 font-medium ${injuryTone(i)}`}>{injuryLabel(i)}</span>
        </li>
      ))}
    </ul>
  );
}
