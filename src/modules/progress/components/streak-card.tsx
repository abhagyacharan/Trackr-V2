'use client';

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { streakLabel, streakTitle } from '@/components/loaded-bar';
import { DURATION, EASE_OUT } from '@/components/motion';
import { AnimatedNumber } from '@/components/ui/number';
import { cn } from '@/lib/cn';
import type { StreakDto } from '../types';
import { PLATE_FILLS } from './weeks-strip';

// The streak as a loaded bar on 1a (DESIGN.md "Signature"; screens 1a, _app.js loadedBar):
// a plate per streak week, this week's plate dashed and filling done / target, and the seven
// day dots beside the bar. Motion (1a notes): a new plate slides on from the right and this
// week's plate fills one step, base 200 ms ease-out; reduced motion changes in place.

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
/** Plates that fit on the 150-unit bar beside this week's plate; the number stays as text. */
export const MAX_PLATES = 5;

const BAR_Y = 32;
const PLATE_X0 = 26;
const PLATE_STEP = 20;
const PLATE_H = 60;

/**
 * The finished weeks drawn as plates: the streak minus this week when this week is already
 * met (this week has its own plate, filled), at most MAX_PLATES.
 */
export function platesFor(streak: Pick<StreakDto, 'weeks' | 'target' | 'thisWeek'>): {
  /** Finished streak weeks. */
  finished: number;
  /** Plates drawn (the last `shown` of the finished weeks). */
  shown: number;
  /** This week's fill, 0..1. */
  fill: number;
} {
  const met = streak.thisWeek.done >= streak.target;
  const finished = Math.max(0, streak.weeks - (met ? 1 : 0));
  const fill =
    streak.target > 0 ? Math.min(streak.thisWeek.done, streak.target) / streak.target : 0;
  return { finished, shown: Math.min(finished, MAX_PLATES), fill };
}

/** "Trained Monday and Thursday." or "No gym days yet this week." */
export function trainedDaysText(days: readonly boolean[]): string {
  const names = DAY_NAMES.filter((_, i) => days[i]);
  if (names.length === 0) return 'No gym days yet this week.';
  const list =
    names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  return `Trained ${list}.`;
}

export function StreakCard({
  streak,
  compact = false,
  className,
}: {
  streak: StreakDto;
  /** Without the seven day dots (narrow places). */
  compact?: boolean;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const transition = { duration: reduce ? 0 : DURATION.base, ease: EASE_OUT };
  const { finished, shown, fill } = platesFor(streak);
  const { done, days, todayIndex } = streak.thisWeek;
  const fillH = PLATE_H * fill;
  const first = finished - shown; // the week index of the first plate drawn

  return (
    <div
      data-card=""
      data-streak={streak.weeks}
      className={cn('rounded-md bg-surface px-[14px] pt-3 pb-[10px]', className)}
    >
      <div className="flex items-center gap-[14px]">
        <svg
          viewBox="0 0 150 64"
          role="img"
          aria-label={`${streakLabel(streak.weeks, done, streak.target)} ${trainedDaysText(days)}`}
          className="block h-16 w-[150px] shrink-0"
        >
          <rect
            x={0}
            y={BAR_Y - 3}
            width={150}
            height={6}
            rx={3}
            className="fill-muted"
            opacity={0.55}
          />
          <rect x={14} y={BAR_Y - 10} width={8} height={20} rx={2} className="fill-muted" />
          <AnimatePresence initial={false}>
            {Array.from({ length: shown }, (_, i) => {
              const week = first + i;
              return (
                <motion.g
                  key={week}
                  data-plate=""
                  initial={{ x: PLATE_STEP, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={transition}
                >
                  <rect
                    x={PLATE_X0 + PLATE_STEP * i}
                    y={2}
                    width={17}
                    height={PLATE_H}
                    rx={4}
                    className={PLATE_FILLS[week % PLATE_FILLS.length]}
                  />
                  <rect
                    x={PLATE_X0 + PLATE_STEP * i + 6.5}
                    y={8}
                    width={4}
                    height={48}
                    rx={2}
                    className="fill-bore"
                  />
                </motion.g>
              );
            })}
          </AnimatePresence>
          <motion.g
            data-this-week=""
            initial={false}
            animate={{ x: PLATE_STEP * shown }}
            transition={transition}
          >
            <rect
              x={PLATE_X0 + 1}
              y={3}
              width={15}
              height={PLATE_H - 2}
              rx={4}
              fill="none"
              className="stroke-accent"
              strokeWidth={2}
              strokeDasharray="4 3"
            />
            <motion.rect
              data-fill=""
              x={PLATE_X0}
              width={17}
              rx={4}
              className="fill-accent"
              initial={false}
              animate={{ attrY: 2 + PLATE_H - fillH, height: fillH }}
              transition={transition}
            />
          </motion.g>
        </svg>
        {compact ? null : (
          <div className="flex flex-1 justify-between" aria-hidden="true">
            {DAY_LETTERS.map((letter, d) => (
              <span
                key={d}
                title={DAY_NAMES[d]}
                data-day={d}
                data-on={days[d] ? '' : undefined}
                data-today={d === todayIndex ? '' : undefined}
                className={cn(
                  'grid justify-items-center gap-[6px] text-day-letter font-bold text-muted',
                  d === todayIndex && 'text-ink',
                )}
              >
                <i
                  className={cn(
                    'size-3 rounded-full',
                    days[d] ? 'bg-ink' : 'shadow-[inset_0_0_0_1.5px_var(--muted)]',
                  )}
                />
                {letter}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="mt-[6px] flex items-baseline justify-between text-sm" aria-hidden="true">
        <b className="font-display text-num-chip font-extrabold">
          {streak.weeks > 0 ? (
            <>
              <AnimatedNumber value={streak.weeks} />
              -week streak
            </>
          ) : (
            streakTitle(0)
          )}
        </b>
        <span className="text-muted">
          {done} of {streak.target} this week
        </span>
      </div>
    </div>
  );
}
