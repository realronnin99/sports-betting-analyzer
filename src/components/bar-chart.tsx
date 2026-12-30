"use client";

import { useState } from "react";
import { ticks, Tooltip, useWidth } from "./chart-frame";

export interface Bar {
  label: string;
  value: number;
  detail: string;
}

/**
 * Columns, oldest to newest. With a reference line, bars above it are green and
 * the rest gray; without one, positive bars are green and negative bars red.
 */
export function BarChart({ bars, reference, title, valueLabel, rowLabel = "Game", format, axisFormat = String }: {
  bars: Bar[];
  reference?: { value: number; label: string };
  title: string;
  valueLabel: string;
  /** What each bar is, for the table. */
  rowLabel?: string;
  /** Full values, such as money. */
  format?: (x: number) => string;
  axisFormat?: (x: number) => string;
}) {
  const { ref, width } = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const height = 210;
  const values = bars.map((b) => b.value);
  const scale = ticks(Math.min(0, ...values), Math.max(1, reference?.value ?? 0, ...values));
  const m = { top: 26, right: 4, bottom: 24, left: Math.max(34, 12 + 7 * Math.max(...scale.map((t) => axisFormat(t).length))) };
  const [lo, hi] = [scale[0], scale[scale.length - 1]];
  const y = (v: number) => m.top + ((hi - v) / (hi - lo)) * (height - m.top - m.bottom);
  const slot = Math.max(0, width - m.left - m.right) / bars.length;
  const thick = Math.max(2, Math.min(24, slot - 4));
  const every = Math.max(1, Math.ceil(48 / Math.max(1, slot)));
  const above = (v: number) => (reference ? v > reference.value : v > 0);

  const path = (v: number, x: number) => {
    const [y0, y1] = [y(0), y(v)];
    const r = Math.min(4, Math.abs(y1 - y0), thick / 2);
    const d = v >= 0 ? 1 : -1;
    return `M${x},${y0}V${y1 + d * r}Q${x},${y1} ${x + r},${y1}H${x + thick - r}Q${x + thick},${y1} ${x + thick},${y1 + d * r}V${y0}Z`;
  };

  return (
    <div>
      <div ref={ref} className="relative" style={{ height }} onPointerLeave={() => setActive(null)}>
        {width > 0 ? (
          <svg width={width} height={height} role="img" aria-label={`${title}. Values are listed in the table below.`}>
            {scale.map((t) => (
              <g key={t}>
                <line x1={m.left} x2={width - m.right} y1={y(t)} y2={y(t)} className={t === 0 ? "stroke-mark-off" : "stroke-line"} />
                <text x={m.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted text-[11px] tabular-nums">{axisFormat(t)}</text>
              </g>
            ))}
            {bars.map((b, i) => {
              const x = m.left + i * slot + (slot - thick) / 2;
              const fill = above(b.value) ? "fill-mark" : reference || b.value === 0 ? "fill-mark-off" : "fill-mark-loss";
              return (
                <g key={i} onPointerEnter={() => setActive(i)} onPointerDown={() => setActive(i)}>
                  <rect x={m.left + i * slot} y={m.top} width={slot} height={height - m.top - m.bottom} fill="transparent" />
                  {b.value !== 0 ? <path d={path(b.value, x)} className={fill} opacity={active === null || active === i ? 1 : 0.5} /> : null}
                  {(bars.length - 1 - i) % every === 0 ? (
                    <text x={x + thick / 2} y={height - 6} textAnchor="middle" className="fill-muted text-[11px]">{b.label}</text>
                  ) : null}
                </g>
              );
            })}
            {reference ? (
              <g>
                <line x1={m.left} x2={width - m.right} y1={y(reference.value)} y2={y(reference.value)} strokeDasharray="6 4" strokeWidth={1.5} className="stroke-ink" />
                <text x={width - m.right} y={12} textAnchor="end" className="fill-ink text-[11px]">- - {reference.label}</text>
              </g>
            ) : null}
          </svg>
        ) : null}
        {active !== null && bars[active] ? (
          <Tooltip x={m.left + (active + 0.5) * slot} width={width}>
            <strong className="text-sm">{format ? format(bars[active].value) : `${bars[active].value} ${valueLabel}`}</strong>
            <br />
            <span className="text-muted">{bars[active].detail}</span>
          </Tooltip>
        ) : null}
      </div>
      <details className="mt-2 text-sm">
        <summary className="flex min-h-11 cursor-pointer items-center text-muted hover:text-ink">Show as table</summary>
        <table className="w-full">
          <thead><tr className="border-b border-line"><th className="th">{rowLabel}</th><th className="th text-right">{valueLabel}</th></tr></thead>
          <tbody>
            {[...bars].reverse().map((b, i) => (
              <tr key={i} className="border-b border-line last:border-0"><td className="td">{b.detail}</td><td className="td text-right tabular-nums">{format ? format(b.value) : b.value}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
