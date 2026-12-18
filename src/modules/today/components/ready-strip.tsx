'use client';

import * as React from 'react';
import { cn } from '@/lib/cn';
import type { ReadyMetric } from '@/modules/insights/types';
import { formatDay } from '../format-date';
import { stripSummary } from './ready-text';

// 1g's 14-day strip (_charts.js `strip`): the days as dots on a zoomed scale, your normal as a
// dashed line inside a shaded band (the range that still counts as normal), today the last dot,
// larger and ringed, and labelled "Today" in text. A day with no value is a short dashed stub on
// the baseline. Plate blue: these are Fitbit numbers. Our own SVG, tokens only; the viewBox
// follows the drawn width so the 12 px labels stay 12 px. Drawn in place (no draw-on).

const PAD = { left: 6, right: 6, top: 8, bottom: 20 } as const;
export const STRIP_H = 64;

export type StripLayout = {
  /** y of a value. */
  y: (v: number) => number;
  /** x of the i-th day. */
  x: (i: number) => number;
};

/**
 * The strip's scale: zoomed to the values and the band, with a little room (15 % of the band's
 * width, or of the values' spread without a band) above and below.
 */
export function stripLayout(
  values: readonly (number | null)[],
  band: [number, number] | null,
  normal: number | null,
  w: number,
  h: number = STRIP_H,
): StripLayout {
  const known = values.filter((v): v is number => v !== null);
  const all = [...known, ...(band ?? []), ...(normal !== null ? [normal] : [])];
  let lo = all.length ? Math.min(...all) : 0;
  let hi = all.length ? Math.max(...all) : 1;
  const spread = band ? band[1] - band[0] : hi - lo;
  const pad = spread > 0 ? spread * 0.15 : 1;
  lo -= pad;
  hi += pad;
  const n = values.length;
  const x0 = PAD.left + 6;
  const x1 = w - PAD.right - 6;
  return {
    y: (v) => PAD.top + (h - PAD.top - PAD.bottom) * (1 - (v - lo) / (hi - lo)),
    x: (i) => (n <= 1 ? (x0 + x1) / 2 : x0 + (i * (x1 - x0)) / (n - 1)),
  };
}

export function ReadyStrip({ metric, className }: { metric: ReadyMetric; className?: string }) {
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

  const days = metric.strip;
  if (days.length === 0) return null;
  const h = STRIP_H;
  const { x, y } = stripLayout(
    days.map((d) => d.value),
    metric.band,
    metric.normal,
    w,
    h,
  );
  const base = h - PAD.bottom;
  const last = days.length - 1;

  return (
    <div ref={ref} className={className}>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        role="img"
        aria-label={stripSummary(metric)}
        data-chart="strip"
        className="block h-auto w-full overflow-visible font-body"
      >
        {metric.band ? (
          <rect
            data-band=""
            x={PAD.left}
            y={y(metric.band[1])}
            width={w - PAD.left - PAD.right}
            height={Math.max(0, y(metric.band[0]) - y(metric.band[1]))}
            rx={4}
            strokeWidth={1}
            className="fill-surface stroke-hairline"
          />
        ) : null}
        {metric.normal !== null ? (
          <line
            data-normal=""
            x1={PAD.left}
            x2={w - PAD.right}
            y1={y(metric.normal)}
            y2={y(metric.normal)}
            strokeWidth={1.5}
            strokeDasharray="4 4"
            className="stroke-muted"
          />
        ) : null}
        {days.map((d, i) =>
          d.value === null ? (
            <line
              key={d.date}
              data-missing={d.date}
              x1={x(i)}
              x2={x(i)}
              y1={base - 10}
              y2={base}
              strokeWidth={1.5}
              strokeDasharray="2 2"
              className="stroke-muted"
            />
          ) : (
            <circle
              key={d.date}
              data-day={d.date}
              cx={x(i)}
              cy={y(d.value)}
              r={i === last ? 6 : 3.5}
              strokeWidth={i === last ? 2 : 0}
              className={cn(i === last ? 'fill-act stroke-surface' : 'fill-act-fill')}
            />
          ),
        )}
        <text
          x={PAD.left}
          y={h - 4}
          textAnchor="start"
          aria-hidden="true"
          className="fill-muted text-chart font-semibold"
        >
          {formatDay(days[0].date).slice(4)}
        </text>
        <text
          x={w - PAD.right}
          y={h - 4}
          textAnchor="end"
          aria-hidden="true"
          className="fill-ink text-chart font-extrabold"
        >
          Today
        </text>
      </svg>
    </div>
  );
}
