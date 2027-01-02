'use client';

import * as React from 'react';
import { FOCUS } from '@/components/ui/styles';
import { cn } from '@/lib/cn';
import { PAD, chartHeight, nearestIndex, xAt, xLabels, yScale } from './line-geometry';

// One lift's trend on 2b (screen 2b, _charts.js line): a 2.5 px ink line through one point per
// day, PR days as red dots with a surface ring, the newest day ringed, one baseline, three y
// labels, month labels. Tap (phone) or hover (desktop) shows a crosshair and a tooltip at once;
// tapping elsewhere clears it. Keyboard: the chart is one stop; Left / Right (Home / End) read
// each day aloud, Escape clears. The numbers are on the page as text as well (best by reps,
// history). Our own SVG, tokens only; the viewBox follows the drawn width so text stays 12 px.

export type LinePoint = {
  /** YYYY-MM-DD: the x labels come from these. */
  date: string;
  /** In display units (kg to 0.1, reps). */
  value: number;
  pr: boolean;
  /** The tooltip's second line before the detail: "7 Dec". */
  label: string;
  /** After the label: the day's best set ("62.5 × 5"). */
  detail?: string;
};

const TIP_H = 44;

export function LineChart({
  points,
  valueText,
  summary,
  integer = false,
  className,
}: {
  points: readonly LinePoint[];
  /** The tooltip's number with its unit: "72.9 kg", "12 reps". */
  valueText: (value: number) => string;
  /** Said by screen readers for the whole chart. */
  summary: string;
  /** Whole-number y labels (reps). */
  integer?: boolean;
  className?: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [w, setW] = React.useState(358);
  const [sel, setSel] = React.useState<number | null>(null);
  const n = points.length;
  const selected = sel !== null && sel < n ? sel : null;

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

  // Tapping anywhere outside the chart clears the selection.
  React.useEffect(() => {
    if (selected === null) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setSel(null);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [selected]);

  if (n === 0) return null;

  const h = chartHeight(w);
  const x0 = PAD.left;
  const x1 = w - PAD.right;
  const base = h - PAD.bottom;
  const { lo, hi, ticks } = yScale(
    points.map((p) => p.value),
    integer,
  );
  const X = (i: number) => xAt(i, n, x0, x1);
  const Y = (v: number) => PAD.top + (base - PAD.top) * (1 - (v - lo) / (hi - lo));
  const labels = xLabels(
    points.map((p) => p.date),
    X,
  );
  const last = n - 1;

  const pick = (clientX: number, svg: SVGSVGElement) => {
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    const xv = ((clientX - rect.left) * w) / rect.width;
    setSel(nearestIndex(xv, n, x0, x1));
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    let next: number | null | undefined;
    if (e.key === 'ArrowLeft') next = selected === null ? last : Math.max(0, selected - 1);
    else if (e.key === 'ArrowRight') next = selected === null ? last : Math.min(last, selected + 1);
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = last;
    else if (e.key === 'Escape' && selected !== null) next = null;
    if (next === undefined) return;
    e.preventDefault();
    setSel(next);
  };

  const p = selected !== null ? points[selected] : null;
  const line1 = p ? `${valueText(p.value)}${p.pr ? ' · PR' : ''}` : '';
  const line2 = p ? `${p.label}${p.detail ? ` · ${p.detail}` : ''}` : '';
  const said = p
    ? `${p.label}: ${valueText(p.value)}${p.pr ? ', PR' : ''}${p.detail ? `, ${p.detail}` : ''}`
    : '';

  let tip: React.ReactNode = null;
  if (p && selected !== null) {
    const x = X(selected);
    const y = Y(p.value);
    // about 7.5 px a character at 15 px bold; never narrower than the prototype's 118
    const tw = Math.min(x1 - x0, Math.max(118, Math.max(line1.length, line2.length) * 7.5 + 20));
    const tx = Math.min(Math.max(x - tw / 2, x0), x1 - tw);
    const ty = y > 70 ? y - 58 : y + 14;
    tip = (
      <g data-tooltip="">
        <line
          x1={x}
          x2={x}
          y1={PAD.top - 4}
          y2={base}
          strokeWidth={1.5}
          strokeDasharray="3 3"
          className="stroke-muted"
        />
        <circle
          cx={x}
          cy={y}
          r={7}
          strokeWidth={2}
          className={cn('stroke-surface', p.pr ? 'fill-pr-fill' : 'fill-ink')}
        />
        <rect x={tx} y={ty} width={tw} height={TIP_H} rx={6} className="fill-ink" />
        <text x={tx + 10} y={ty + 18} className="fill-background text-sm font-extrabold">
          {line1}
        </text>
        <text
          x={tx + 10}
          y={ty + 35}
          className="fill-background text-chart font-semibold opacity-80"
        >
          {line2}
        </text>
      </g>
    );
  }

  return (
    <div
      ref={ref}
      role="group"
      tabIndex={0}
      aria-label={`${summary}. Left and right arrows read each day.`}
      onKeyDown={onKeyDown}
      className={cn('relative rounded-sm', FOCUS, className)}
    >
      <svg
        viewBox={`0 0 ${w} ${h}`}
        aria-hidden="true"
        data-chart=""
        data-points={n}
        className="block h-auto w-full cursor-pointer touch-pan-y overflow-visible font-body select-none"
        onPointerDown={(e) => pick(e.clientX, e.currentTarget)}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse') pick(e.clientX, e.currentTarget);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') setSel(null);
        }}
      >
        {ticks.map((t) => (
          <text
            key={t}
            x={x0 - 8}
            y={Y(t) + 4}
            textAnchor="end"
            className="fill-muted text-chart font-semibold"
          >
            {t.toLocaleString('en-GB', { maximumFractionDigits: 1 })}
          </text>
        ))}
        <line x1={x0} x2={x1} y1={base} y2={base} strokeWidth={1.5} className="stroke-hairline" />
        {labels.map((l) => (
          <text
            key={`${l.i}-${l.text}`}
            x={X(l.i)}
            y={h - 6}
            textAnchor={l.anchor}
            className="fill-muted text-chart font-semibold"
          >
            {l.text}
          </text>
        ))}
        {n > 1 ? (
          <polyline
            data-line=""
            points={points.map((pt, i) => `${X(i).toFixed(1)},${Y(pt.value).toFixed(1)}`).join(' ')}
            fill="none"
            strokeWidth={2.5}
            strokeLinejoin="round"
            strokeLinecap="round"
            className="stroke-ink"
          />
        ) : null}
        {points.map((pt, i) =>
          pt.pr ? (
            <circle
              key={pt.date}
              data-pr=""
              cx={X(i)}
              cy={Y(pt.value)}
              r={5}
              strokeWidth={2}
              className="fill-pr-fill stroke-surface"
            />
          ) : null,
        )}
        {points[last].pr ? null : (
          <circle
            cx={X(last)}
            cy={Y(points[last].value)}
            r={4.5}
            strokeWidth={2}
            className="fill-surface stroke-ink"
          />
        )}
        {tip}
      </svg>
      <span className="sr-only" aria-live="polite">
        {said}
      </span>
    </div>
  );
}
