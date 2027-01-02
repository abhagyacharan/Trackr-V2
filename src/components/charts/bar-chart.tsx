'use client';

import * as React from 'react';
import { FOCUS } from '@/components/ui/styles';
import { cn } from '@/lib/cn';

// One metric per day on 3a (screen 3a, _charts.js bars): plate-blue bars with 4 px rounded tops
// on one recessive baseline, a dashed average line with its label, and an ink square under each
// gym day (so gym days never rely on colour). The selected bar is the brighter blue and the
// others dim; its x label turns ink. Tap a bar (phone, desktop) or focus the chart and use
// Left / Right (Home / End) to choose a day; the parent shows that day's card. Bars redraw in
// place when the data changes (no grow-from-zero). A day without data draws no bar; a 0 draws a
// stub. Our own SVG, tokens only; the viewBox follows the drawn width so text stays 12 px.

export type Bar = {
  /** Unique per bar (the date). */
  key: string;
  /** null: no data that day (no bar). */
  value: number | null;
  gym: boolean;
  /** The x label under the bar; '' for none. */
  label: string;
};

export const BAR_PAD = { left: 4, right: 4, top: 22, bottom: 40 } as const;
export const BAR_H = 200;

export type BarShape = { x: number; w: number; top: number; r: number };

/**
 * Where each bar sits in a `w` × `h` box: slots of equal width with a gap of at least 2 px
 * (a third of the slot for a week, a fifth for a month), heights against the largest of the
 * values and the average (with 8 % headroom). `y(v)` places the average line.
 */
export function barLayout(
  values: readonly (number | null)[],
  w: number,
  h: number = BAR_H,
  avg: number | null = null,
): { slot: number; base: number; bars: (BarShape | null)[]; y: (v: number) => number } {
  const n = Math.max(values.length, 1);
  const present = values.filter((v): v is number => v != null);
  const max = Math.max(...present, avg ?? 0, 0) * 1.08 || 1;
  const slot = (w - BAR_PAD.left - BAR_PAD.right) / n;
  const gap = Math.max(2, slot * (n > 10 ? 0.22 : 0.34));
  const bw = Math.max(slot - gap, 1);
  const base = h - BAR_PAD.bottom;
  const y = (v: number) => BAR_PAD.top + (base - BAR_PAD.top) * (1 - v / max);
  const bars = values.map((v, i) => {
    if (v == null) return null;
    const x = BAR_PAD.left + i * slot + gap / 2;
    const r = Math.min(4, bw / 2);
    const top = base - Math.max(base - y(v), r);
    return { x, w: bw, top, r };
  });
  return { slot, base, bars, y };
}

/** The bar's outline: square on the baseline, rounded at the data end. */
function barPath(b: BarShape, base: number): string {
  const { x, w, top, r } = b;
  return `M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + w - r} Q${x + w},${top} ${x + w},${top + r} V${base} Z`;
}

/** The slot under x (in viewBox units). */
export function slotAt(x: number, n: number, slot: number): number {
  return Math.min(n - 1, Math.max(0, Math.floor((x - BAR_PAD.left) / slot)));
}

export function BarChart({
  bars,
  selected,
  onSelect,
  avg = null,
  avgLabel,
  summary,
  describe,
  className,
}: {
  bars: readonly Bar[];
  /** The chosen bar's index (null: none, nothing dims). */
  selected: number | null;
  onSelect: (index: number) => void;
  /** The dashed line (same units as the values); null: none. */
  avg?: number | null;
  /** The line's label: "avg 7,521". */
  avgLabel?: string;
  /** Said by screen readers for the whole chart. */
  summary: string;
  /** Said when a bar is chosen: "Thursday 10 December: 11,204 steps, gym day". */
  describe: (index: number) => string;
  className?: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [w, setW] = React.useState(334);
  const n = bars.length;
  const sel = selected !== null && selected < n ? selected : null;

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

  // Said only after the user chose a bar (not when the chart first shows).
  const [said, setSaid] = React.useState('');
  const choose = (i: number) => {
    onSelect(i);
    setSaid(describe(i));
  };

  if (n === 0) return null;

  const h = BAR_H;
  const {
    slot,
    base,
    bars: shapes,
    y,
  } = barLayout(
    bars.map((b) => b.value),
    w,
    h,
    avg,
  );
  const last = n - 1;

  const pick = (clientX: number, svg: SVGSVGElement) => {
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    choose(slotAt(((clientX - rect.left) * w) / rect.width, n, slot));
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    let next: number | undefined;
    if (e.key === 'ArrowLeft') next = sel === null ? last : Math.max(0, sel - 1);
    else if (e.key === 'ArrowRight') next = sel === null ? last : Math.min(last, sel + 1);
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = last;
    if (next === undefined) return;
    e.preventDefault();
    choose(next);
  };

  const anchor = (i: number): 'start' | 'middle' | 'end' =>
    n > 10 && i === 0 ? 'start' : n > 10 && i === last ? 'end' : 'middle';

  return (
    <div
      ref={ref}
      role="group"
      tabIndex={0}
      aria-label={`${summary} Left and right arrows choose a day.`}
      onKeyDown={onKeyDown}
      className={cn('relative rounded-sm', FOCUS, className)}
    >
      <svg
        viewBox={`0 0 ${w} ${h}`}
        aria-hidden="true"
        data-chart=""
        data-bars={n}
        className="block h-auto w-full cursor-pointer touch-pan-y overflow-visible font-body select-none"
        onPointerDown={(e) => pick(e.clientX, e.currentTarget)}
      >
        <line
          x1={BAR_PAD.left}
          x2={w - BAR_PAD.right}
          y1={base}
          y2={base}
          strokeWidth={1.5}
          className="stroke-hairline"
        />
        {bars.map((b, i) => {
          const s = shapes[i];
          const cx = BAR_PAD.left + i * slot + slot / 2;
          const on = sel === i;
          return (
            <g key={b.key} data-bar={b.key} data-selected={on || undefined}>
              {s ? (
                <path
                  d={barPath(s, base)}
                  className={cn(
                    'transition-opacity duration-fast ease-out',
                    on ? 'fill-act' : 'fill-act-fill',
                    sel !== null && !on && 'opacity-55',
                  )}
                />
              ) : null}
              {b.gym ? (
                <rect
                  data-gym=""
                  x={cx - 4}
                  y={base + 6}
                  width={8}
                  height={8}
                  rx={2}
                  className="fill-ink"
                />
              ) : null}
              {b.label ? (
                <text
                  x={
                    anchor(i) === 'start'
                      ? BAR_PAD.left
                      : anchor(i) === 'end'
                        ? w - BAR_PAD.right
                        : cx
                  }
                  y={h - 6}
                  textAnchor={anchor(i)}
                  className={cn(
                    'text-chart',
                    on ? 'fill-ink font-extrabold' : 'fill-muted font-semibold',
                  )}
                >
                  {b.label}
                </text>
              ) : null}
            </g>
          );
        })}
        {avg != null ? (
          <g data-avg="">
            <line
              x1={BAR_PAD.left}
              x2={w - BAR_PAD.right}
              y1={y(avg)}
              y2={y(avg)}
              strokeWidth={1.5}
              strokeDasharray="4 4"
              className="stroke-muted"
            />
            {avgLabel ? (
              <text
                x={BAR_PAD.left}
                y={y(avg) - 6}
                textAnchor="start"
                className="fill-muted text-chart font-semibold"
              >
                {avgLabel}
              </text>
            ) : null}
          </g>
        ) : null}
      </svg>
      <span className="sr-only" aria-live="polite">
        {said}
      </span>
    </div>
  );
}
