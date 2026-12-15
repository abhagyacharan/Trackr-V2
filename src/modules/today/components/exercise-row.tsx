'use client';

import { AnimatePresence, motion } from 'motion/react';
import { ChevronRight, CloudOff } from '@/components/icons';
import { AnimatedNumber } from '@/components/ui/number';
import { DURATION, EASE_OUT } from '@/components/motion';
import { gToDisplay, type Units } from '@/modules/lifts/units';
import { rowSummary, setsToday, type TodayRow } from '../summary';

const FORMAT = { maximumFractionDigits: 2, useGrouping: false } as const;

/**
 * One exercise on 1a (the prototypes' .ex): name and last time's best set on the left; on
 * the right today's best set with the set count (a red plate disc when today has a PR),
 * "First log" for a new one, or a chevron. The whole row is a button that opens 1b.
 */
export function ExerciseRow({
  row,
  units,
  today,
  pending,
  onOpen,
}: {
  row: TodayRow;
  units: Units;
  today: string;
  /** Some of today's sets are waiting to sync. */
  pending: boolean;
  onOpen: () => void;
}) {
  const s = rowSummary(row, units, today);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="grid min-h-row w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-[10px] bg-surface px-[14px] py-2 text-left text-ink focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-focus"
    >
      <div>
        <div className="text-base leading-[1.2] font-bold [overflow-wrap:anywhere]">
          {row.exercise.name}
        </div>
        <div className="mt-[3px] text-sm leading-[var(--leading-sm)] text-muted">{s.last}</div>
      </div>
      {s.today ? (
        <div className="flex items-center gap-[10px] text-right">
          <AnimatePresence initial={false}>
            {s.today.pr ? (
              <motion.span
                key="pr"
                aria-hidden="true"
                initial={{ scale: 1 }}
                animate={{ scale: [1, 1.06, 1] }}
                transition={{ duration: DURATION.fast, ease: EASE_OUT }}
                className="grid size-[34px] shrink-0 place-items-center rounded-full bg-pr-fill font-display text-xs font-black tracking-[.04em] text-on-pr shadow-[inset_0_0_0_3px_var(--bore)]"
              >
                PR
              </motion.span>
            ) : null}
          </AnimatePresence>
          <div>
            <span className="sr-only">
              Today {s.today.text}, {setsToday(s.today.count)}
              {s.today.pr ? ', PR' : ''}
              {pending ? ', waiting to sync' : ''}
            </span>
            {/* one line high, as in the prototype: NumberFlow's box is taller (room for the
                roll's fade), so it is centred and may overflow */}
            <span
              aria-hidden="true"
              className="flex h-[1em] items-center justify-end font-display text-num-row leading-none font-extrabold whitespace-nowrap tabular-nums"
            >
              {/* inline, so the spaces in "60 × 5" survive the flex box */}
              <span>
                <TodayNumber row={row} units={units} />
              </span>
            </span>
            <small
              aria-hidden="true"
              className="mt-[2px] flex items-center justify-end gap-1 text-xs whitespace-nowrap text-muted"
            >
              {pending ? <CloudOff size={14} /> : null}
              {setsToday(s.today.count)}
              {s.today.pr ? ' · PR' : ''}
            </small>
          </div>
        </div>
      ) : s.firstLog ? (
        <span className="text-sm font-bold text-muted">First log</span>
      ) : (
        <ChevronRight className="text-muted" />
      )}
    </button>
  );
}

/** Today's best set with NumberFlow, so the numbers roll when a heavier set lands. */
function TodayNumber({ row, units }: { row: TodayRow; units: Units }) {
  const s = rowSummary(row, units);
  if (!s.today) return null;
  const { best } = s.today;
  const w = gToDisplay(best.weightG, units);
  if (row.exercise.kind === 'bodyweight') {
    if (best.weightG === 0) {
      return (
        <>
          <AnimatedNumber value={best.reps} className="font-extrabold" /> reps
        </>
      );
    }
    return (
      <>
        +<AnimatedNumber value={w} format={FORMAT} locales="en-GB" /> ×{' '}
        <AnimatedNumber value={best.reps} />
      </>
    );
  }
  return (
    <>
      <AnimatedNumber value={w} format={FORMAT} locales="en-GB" /> ×{' '}
      <AnimatedNumber value={best.reps} />
    </>
  );
}
