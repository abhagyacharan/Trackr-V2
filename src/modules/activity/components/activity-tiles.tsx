'use client';

import { AnimatedNumber } from '@/components/ui/number';
import { cn } from '@/lib/cn';
import type { ActivityDayValues } from '../types';
import { distanceIn, distanceUnit, formatValue, type Units } from './format';

// 3a's numbers for today, each with its 7-day average (screen 3a .tiles): one grid, 2 across on
// the phone and 3 on desktop. The four activity values here; resting heart rate and Ready to
// train come in as children. Numbers are plate blue (activity's colour) and change in
// place with NumberFlow; `stale` (access ended) greys them, as the day may not be over.

type TileKey = keyof ActivityDayValues;

const TILES: readonly { key: TileKey; label: string; unit: (u: Units) => string }[] = [
  { key: 'steps', label: 'Steps', unit: () => '' },
  { key: 'activeMinutes', label: 'Active minutes', unit: () => 'min' },
  { key: 'caloriesKcal', label: 'Calories', unit: () => 'kcal' },
  { key: 'distanceM', label: 'Distance', unit: (u) => distanceUnit(u) },
];

function Num({ k, v, units }: { k: TileKey; v: number; units: Units }) {
  if (k === 'distanceM') {
    return (
      <AnimatedNumber
        value={distanceIn(v, units)}
        locales="en-GB"
        format={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }}
      />
    );
  }
  return <AnimatedNumber value={v} locales="en-GB" />;
}

export function ActivityTiles({
  today,
  avg7,
  units,
  stale = false,
  className,
  children,
}: {
  /** Today's values (null: no data yet). */
  today: ActivityDayValues;
  avg7: ActivityDayValues;
  units: Units;
  /** Access ended: the numbers may be old, so they show muted. */
  stale?: boolean;
  className?: string;
  /** Resting heart rate and Ready to train (`li`s), when allowed. */
  children?: React.ReactNode;
}) {
  return (
    <ul
      aria-label="Today"
      className={cn('grid grid-cols-2 gap-2 lg:grid-cols-3', className)}
      data-stale={stale || undefined}
    >
      {TILES.map(({ key, label, unit }) => {
        const v = today[key];
        const a = avg7[key];
        const u = unit(units);
        const said = `${label}: ${v == null ? 'no data yet' : `${formatValue(key, v, units)}${u ? ` ${u}` : ''}`}`;
        return (
          <li
            key={key}
            data-tile={key}
            className="grid content-start rounded-md bg-surface px-[14px] py-3"
          >
            <span className="sr-only">{said}</span>
            <span aria-hidden="true" className="text-sm font-bold">
              {label}
            </span>
            <span
              aria-hidden="true"
              className={cn(
                'mt-[2px] block font-display text-head-desk leading-[1.05] font-extrabold whitespace-nowrap tabular-nums [--number-flow-mask-height:0.05em] lg:text-2xl lg:leading-[var(--leading-2xl)]',
                stale ? 'text-muted' : 'text-act',
              )}
            >
              {v == null ? '–' : <Num k={key} v={v} units={units} />}
              {u && v != null ? (
                <small className="ml-[3px] font-body text-sm leading-none font-bold text-muted">
                  {u}
                </small>
              ) : null}
            </span>
            <span className="text-xs text-muted">
              {a == null ? 'No 7-day average yet' : `avg ${formatValue(key, a, units)} · 7 days`}
            </span>
          </li>
        );
      })}
      {children}
    </ul>
  );
}
