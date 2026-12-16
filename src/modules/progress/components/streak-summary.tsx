'use client';

import { AnimatedNumber } from '@/components/ui/number';
import { cn } from '@/lib/cn';
import type { ProgressDto } from '../types';
import { WeeksStrip } from './weeks-strip';

/**
 * 2a's streak card (screen 2a .weeks-card): "3-week streak" and this week's count, the last 8
 * weeks as plates (WeeksStrip), then this month in one line: gym days and PRs. `empty` (no
 * lifts yet): "No streak yet" and how the first plate goes on, instead of the weeks.
 * On the desktop panel the card steps to the well (data-card, ShellPanel).
 */
export function StreakSummary({
  data,
  month,
  empty,
  className,
}: {
  data: Pick<ProgressDto, 'streak' | 'month'>;
  /** "December". */
  month: string;
  empty: boolean;
  className?: string;
}) {
  const { streak } = data;
  const { done } = streak.thisWeek;
  const title = streak.weeks > 0 ? `${streak.weeks}-week streak` : 'No streak yet';
  const gym = data.month.gymDays;
  const prs = data.month.prs;
  return (
    <div
      data-card=""
      data-testid="streak-summary"
      className={cn('rounded-md bg-surface px-[14px] pt-3 pb-[10px]', className)}
    >
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="sr-only">
          {title}, {done} of {streak.target} gym days this week.
        </span>
        <b aria-hidden="true" className="font-display text-num-chip font-extrabold">
          {streak.weeks > 0 ? (
            <>
              <AnimatedNumber value={streak.weeks} />
              -week streak
            </>
          ) : (
            title
          )}
        </b>
        <span aria-hidden="true" className="text-muted">
          {done} of {streak.target} this week
        </span>
      </div>
      {empty ? (
        <p className="mt-[6px] text-sm text-muted">
          Reach {streak.target} gym {streak.target === 1 ? 'day' : 'days'} in a week and the first
          plate goes on the bar.
        </p>
      ) : (
        <WeeksStrip streak={streak} />
      )}
      <p className="mt-3 flex flex-wrap items-baseline gap-4 border-t-2 border-background pt-3 text-sm text-muted">
        <span>
          <b className="mr-1 font-display text-lg font-extrabold text-ink tabular-nums">{gym}</b>
          gym {gym === 1 ? 'day' : 'days'}
        </span>
        <span>
          <b className="mr-1 font-display text-lg font-extrabold text-pr tabular-nums">{prs}</b>
          {prs === 1 ? 'PR' : 'PRs'} in {month}
        </span>
      </p>
    </div>
  );
}
