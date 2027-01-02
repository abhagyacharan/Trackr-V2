'use client';

import * as React from 'react';
import { FOCUS } from '@/components/ui/styles';
import { cn } from '@/lib/cn';

// The heart rate over an activity (screen 3d, _workouts.js hrChart): one plate-blue line (a Fitbit
// number) on one recessive baseline with three y labels, broken where there is no reading; each
// set an ink square under the axis, a PR set a red one with "PR" under it. The chosen set gets a
// crosshair and the others dim; its numbers are said in text under the chart by the parent. A
// press anywhere picks the nearest set; with the focus on the chart, Left / Right (Home / End) go
// through them. Our own SVG, tokens only; the viewBox follows the drawn width so text stays 12 px.

export type HeartMark = {
  id: string;
  /** Milliseconds after the start. */
  at: number;
  pr: boolean;
};

/** A stretch of the session named over the line: the sets, or the steady cardio after them. */
export type HeartChartPart = {
  /** Milliseconds after the start. */
  from: number;
  to: number;
  name: string;
  /** Blue and shaded; the sets are ink. */
  cardio: boolean;
};

export const HEART_PAD = { left: 34, right: 6, top: 14, bottom: 54 } as const;
/** The prototype's 190 px and a line for "PR" between the squares and the times. */
export const HEART_H = 202;
/** More room at the top for the parts' names. */
export const PARTS_H = 24;
/** "PR" under two sets closer than this would run together: the first one says it. */
const PR_GAP = 18;

/** The y range on tens with a little room, and its three labels. */
export function heartScale(series: readonly (number | null)[]): {
  lo: number;
  hi: number;
  ticks: number[];
} {
  const read = series.filter((v): v is number => v !== null);
  const lo = Math.floor((read.reduce((a, b) => Math.min(a, b), Infinity) - 4) / 10) * 10;
  const hi = Math.ceil((read.reduce((a, b) => Math.max(a, b), -Infinity) + 2) / 10) * 10;
  return { lo, hi, ticks: [lo, Math.round((lo + hi) / 20) * 10, hi] };
}

/** The stretches of steps that have a reading, as index lists. */
export function heartRuns(series: readonly (number | null)[]): number[][] {
  const runs: number[][] = [];
  let run: number[] | null = null;
  series.forEach((v, i) => {
    if (v === null) run = null;
    else if (run) run.push(i);
    else runs.push((run = [i]));
  });
  return runs;
}

/** The index of the x closest to `x`. */
export function nearest(x: number, xs: readonly number[]): number {
  return xs.reduce((best, v, i) => (Math.abs(v - x) < Math.abs(xs[best] - x) ? i : best), 0);
}

export function HeartChart({
  series,
  stepS,
  durationMs,
  from,
  to,
  marks,
  parts = [],
  selected,
  onSelect,
  summary,
}: {
  /** One value per step from the start; null: no reading. At least one is not null. */
  series: readonly (number | null)[];
  stepS: number;
  durationMs: number;
  /** The x axis' ends ("17:31", "18:35"). */
  from: string;
  to: string;
  /** The sets, in time order. */
  marks: readonly HeartMark[];
  /** Named over the line, in time order. */
  parts?: readonly HeartChartPart[];
  /** The chosen set's index; null with no sets. */
  selected: number | null;
  onSelect: (index: number) => void;
  /** Said by screen readers for the whole chart. */
  summary: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [w, setW] = React.useState(326);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const width = Math.round(el.getBoundingClientRect().width);
      if (width > 0) setW(width);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { left, right, bottom } = HEART_PAD;
  const extra = parts.length ? PARTS_H : 0;
  const top = HEART_PAD.top + extra;
  const height = HEART_H + extra;
  const base = height - bottom;
  const stepMs = stepS * 1000;
  const { lo, hi, ticks } = React.useMemo(() => heartScale(series), [series]);
  const x = (ms: number) =>
    left + (Math.min(Math.max(ms, 0), durationMs) * (w - left - right)) / Math.max(durationMs, 1);
  const y = (v: number) => top + (base - top) * (1 - (v - lo) / (hi - lo));
  const at = (i: number) => x(i * stepMs);
  const xs = marks.map((m) => x(m.at));

  const chosen = selected === null ? undefined : marks[selected];
  const reading = chosen ? series[Math.round(chosen.at / stepMs)] : undefined;

  const said: number[] = [];
  marks.forEach((m, i) => {
    const before = said.at(-1);
    if (m.pr && (before === undefined || xs[i] - xs[before] >= PR_GAP)) said.push(i);
  });

  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || xs.length === 0) return;
    onSelect(nearest(((e.clientX - rect.left) * w) / rect.width, xs));
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const last = marks.length - 1;
    const now = selected ?? 0;
    const next = {
      ArrowLeft: Math.max(0, now - 1),
      ArrowRight: Math.min(last, now + 1),
      Home: 0,
      End: last,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    onSelect(next);
  };

  const sets = marks.length > 0;
  return (
    <div
      ref={ref}
      {...(sets
        ? {
            role: 'group',
            tabIndex: 0,
            onKeyDown,
            'aria-label': `${summary} Left and right arrows choose a set.`,
          }
        : { role: 'img', 'aria-label': summary })}
      className={cn('rounded-sm', FOCUS)}
    >
      <svg
        viewBox={`0 0 ${w} ${height}`}
        aria-hidden="true"
        data-chart=""
        className={cn(
          'block h-auto w-full touch-pan-y overflow-visible font-body select-none',
          sets && 'cursor-pointer',
        )}
        onPointerDown={sets ? pick : undefined}
      >
        {/* the whole chart takes the press, not only what is drawn */}
        <rect width={w} height={height} fill="transparent" />
        {parts.map((p) => {
          const [x1, x2] = [x(p.from), x(p.to)];
          const y1 = top - 18;
          return (
            <g key={p.name} data-part={p.name}>
              {p.cardio ? (
                <rect
                  x={x1}
                  y={y1}
                  width={x2 - x1}
                  height={base - y1}
                  className="fill-act opacity-[.12]"
                />
              ) : null}
              <line
                x1={x1}
                x2={x2}
                y1={y1}
                y2={y1}
                strokeWidth={2}
                className={p.cardio ? 'stroke-act' : 'stroke-ink'}
              />
              <text
                x={p.cardio ? x2 : x1}
                y={y1 - 8}
                textAnchor={p.cardio ? 'end' : 'start'}
                className="fill-muted text-chart font-semibold"
              >
                {p.name}
              </text>
            </g>
          );
        })}
        {ticks.map((v) => (
          <text
            key={v}
            x={left - 8}
            y={y(v) + 4}
            textAnchor="end"
            className="fill-muted text-chart font-semibold"
          >
            {v}
          </text>
        ))}
        <line
          x1={left}
          x2={w - right}
          y1={base}
          y2={base}
          strokeWidth={1.5}
          className="stroke-hairline"
        />
        {selected !== null && chosen ? (
          <line
            data-crosshair=""
            x1={xs[selected]}
            x2={xs[selected]}
            y1={top - 6}
            y2={base}
            strokeWidth={1.5}
            strokeDasharray="3 3"
            className="stroke-muted"
          />
        ) : null}
        {heartRuns(series).map((run) => (
          <path
            key={run[0]}
            data-run={run.length}
            // a lone reading is a line of no length: its round ends draw a dot
            d={`M${run.map((i) => `${at(i).toFixed(1)},${y(series[i]!).toFixed(1)}`).join(' L')}${run.length === 1 ? ' h0.01' : ''}`}
            fill="none"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            className="stroke-act"
          />
        ))}
        {marks.map((m, i) => {
          const on = i === selected;
          const size = on ? 11 : 8;
          return (
            <rect
              key={m.id}
              data-set={m.id}
              data-selected={on || undefined}
              x={xs[i] - size / 2}
              y={base + 10 - size / 2}
              width={size}
              height={size}
              rx={2}
              className={cn(m.pr ? 'fill-pr-fill' : 'fill-ink', !on && 'opacity-50')}
            />
          );
        })}
        {said.map((i) => (
          <text
            key={marks[i].id}
            data-pr=""
            x={xs[i]}
            y={base + 29}
            textAnchor="middle"
            className="fill-pr text-chart font-extrabold"
          >
            PR
          </text>
        ))}
        {chosen && selected !== null && reading != null ? (
          <circle
            data-reading=""
            cx={xs[selected]}
            cy={y(reading)}
            r={6}
            strokeWidth={2}
            className="fill-act stroke-surface"
          />
        ) : null}
        <text x={left} y={height - 6} className="fill-muted text-chart font-semibold">
          {from}
        </text>
        <text
          x={w - right}
          y={height - 6}
          textAnchor="end"
          className="fill-muted text-chart font-semibold"
        >
          {to}
        </text>
      </svg>
    </div>
  );
}
