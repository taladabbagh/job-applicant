"use client";

import Link from "next/link";
import { useState } from "react";
import { cn } from "./ui";

// Single-series charts: one accent hue, values as text tokens, hover detail,
// 4px rounded data-ends anchored to the baseline. No legend needed (one series).

export interface BarDatum {
  key: string;
  label: string;
  value: number;
  href?: string;
  detail?: string;
}

/** Horizontal bar list: label + bar + value. Doubles as its own table view. */
export function BarList({ data, max, emptyLabel = "No data yet", valueSuffix = "" }: { data: BarDatum[]; max?: number; emptyLabel?: string; valueSuffix?: string }) {
  const top = max ?? Math.max(1, ...data.map((d) => d.value));
  if (!data.length) return <p className="py-6 text-center text-[13px] text-muted">{emptyLabel}</p>;
  return (
    <ul className="space-y-2.5">
      {data.map((d) => {
        const inner = (
          <>
            <div className="mb-1 flex items-baseline justify-between gap-3 text-[12.5px]">
              <span className="truncate text-fg-2">{d.label}</span>
              <span className="tabular shrink-0 font-medium text-fg">
                {d.value}
                {valueSuffix}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-surface-2">
              <div className="h-full rounded-r-[4px] rounded-l-[2px] bg-accent transition-[width] duration-500 group-hover:bg-accent-hover" style={{ width: `${d.value ? Math.max(2, (d.value / top) * 100) : 0}%` }} />
            </div>
          </>
        );
        return (
          <li key={d.key} title={d.detail ?? `${d.label}: ${d.value}${valueSuffix}`}>
            {d.href ? (
              <Link href={d.href} className="group block rounded-md focus-visible:outline-2">
                {inner}
              </Link>
            ) : (
              <div className="group">{inner}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Vertical columns (e.g. score distribution, weekly volume) with a hover readout. */
export function Columns({ data, height = 120, ariaLabel, highlightFrom }: { data: BarDatum[]; height?: number; ariaLabel: string; highlightFrom?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const top = Math.max(1, ...data.map((d) => d.value));
  const active = hover != null ? data[hover] : null;
  return (
    <figure aria-label={ariaLabel}>
      <div className="mb-2 h-5 text-[12px] text-muted" aria-live="polite">
        {active ? (
          <span>
            <span className="font-medium text-fg">{active.value}</span> · {active.detail ?? active.label}
          </span>
        ) : (
          <span className="text-faint">Hover a column for details</span>
        )}
      </div>
      <div className="flex items-end gap-[2px] border-b border-border" style={{ height }} onMouseLeave={() => setHover(null)}>
        {data.map((d, i) => (
          <button
            key={d.key}
            type="button"
            aria-label={`${d.label}: ${d.value}`}
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
            className="group flex h-full flex-1 items-end focus-visible:outline-none"
          >
            <span
              className={cn(
                "block w-full rounded-t-[4px] transition-[height,background,opacity] duration-300",
                highlightFrom != null && i < highlightFrom ? "bg-border-strong" : "bg-accent",
                hover != null && hover !== i && "opacity-45",
                "group-focus-visible:ring-2 group-focus-visible:ring-[var(--ring)]",
              )}
              style={{ height: d.value ? `${Math.max(3, (d.value / top) * 100)}%` : "2px", opacity: d.value ? undefined : 0.35 }}
            />
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex gap-[2px] text-[10.5px] text-faint">
        {data.map((d, i) => (
          <span key={d.key} className="tabular flex-1 truncate text-center">
            {data.length <= 10 || i % 2 === 0 ? d.label : ""}
          </span>
        ))}
      </div>
    </figure>
  );
}

/** Pipeline funnel: stages as horizontal steps with counts. */
export function Funnel({ stages }: { stages: { key: string; label: string; value: number; href: string }[] }) {
  const top = Math.max(1, ...stages.map((s) => s.value));
  return (
    <ol className="space-y-1.5">
      {stages.map((s) => (
        <li key={s.key}>
          <Link href={s.href} className="group grid grid-cols-[9.5rem_1fr_2.5rem] items-center gap-3 rounded-md py-0.5 text-[12.5px] focus-visible:outline-2" title={`${s.label}: ${s.value}`}>
            <span className="truncate text-fg-2 group-hover:text-fg">{s.label}</span>
            <span className="h-5 rounded-[4px] bg-surface-2">
              <span className="block h-full rounded-[4px] bg-accent/85 transition-[width] duration-500 group-hover:bg-accent" style={{ width: `${s.value ? Math.max(1.5, (s.value / top) * 100) : 0}%` }} />
            </span>
            <span className="tabular text-right font-medium">{s.value}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
