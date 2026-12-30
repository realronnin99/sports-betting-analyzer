"use client";

import { useState } from "react";
import type { ProfitPoint } from "@/lib/bets";
import { money, shortDate } from "@/lib/format";
import { ticks, Tooltip, useWidth } from "./chart-frame";

/** Running profit after each settled bet. */
export function ProfitChart({ points }: { points: ProfitPoint[] }) {
  const { ref, width } = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const height = 220;
  const m = { top: 14, right: 12, bottom: 24, left: 52 };
  const totals = [0, ...points.map((p) => p.total)];
  const scale = ticks(Math.min(...totals), Math.max(...totals, 1));
  const [lo, hi] = [scale[0], scale[scale.length - 1]];
  const plot = Math.max(1, width - m.left - m.right);
  const x = (i: number) => m.left + (i / (totals.length - 1)) * plot;
  const y = (v: number) => m.top + ((hi - v) / (hi - lo)) * (height - m.top - m.bottom);
  const line = totals.map((t, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(t).toFixed(1)}`).join("");
  const last = totals.length - 1;
  // Colored by where things stand now, matching the headline number.
  const [fill, stroke] = totals[last] < 0 ? ["fill-mark-loss", "stroke-mark-loss"] : ["fill-mark", "stroke-mark"];
  const shown = active ?? last;
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    setActive(Math.min(last, Math.max(1, Math.round(((px - m.left) / plot) * last))));
  };

  return (
    <div ref={ref} className="relative touch-pan-y" style={{ height }} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setActive(null)}>
      {width > 0 ? (
        <svg width={width} height={height} role="img" aria-label={`Running profit over ${points.length} settled bets, ending at ${money(totals[last], true)}. Each bet is listed in the bet history.`}>
          {scale.map((t) => (
            <g key={t}>
              <line x1={m.left} x2={width - m.right} y1={y(t)} y2={y(t)} className={t === 0 ? "stroke-mark-off" : "stroke-line"} />
              <text x={m.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted text-[11px] tabular-nums">{t < 0 ? "−" : ""}${Math.abs(t).toLocaleString("en-US")}</text>
            </g>
          ))}
          <path d={`${line}L${x(last)},${y(0)}L${x(0)},${y(0)}Z`} className={fill} opacity={0.14} />
          <path d={line} fill="none" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" className={stroke} />
          {active !== null ? <line x1={x(active)} x2={x(active)} y1={m.top} y2={height - m.bottom} className="stroke-muted" /> : null}
          <circle cx={x(shown)} cy={y(totals[shown])} r={5} strokeWidth={2} className={`${fill} stroke-card`} />
          <text x={m.left} y={height - 6} className="fill-muted text-[11px]">{shortDate(points[0].date)}</text>
          <text x={width - m.right} y={height - 6} textAnchor="end" className="fill-muted text-[11px]">{shortDate(points[points.length - 1].date)}</text>
        </svg>
      ) : null}
      {active !== null && points[active - 1] ? (
        <Tooltip x={x(active)} width={width}>
          <strong className="text-sm">{money(points[active - 1].total, true)}</strong> <span className="text-muted">running</span>
          <br />
          <span className="text-muted">{shortDate(points[active - 1].date)}: {points[active - 1].label}, {money(points[active - 1].profit, true)}</span>
        </Tooltip>
      ) : null}
    </div>
  );
}
