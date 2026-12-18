import Link from 'next/link';
import { TrendingUp } from '@/components/icons';
import { Sparkline } from '@/components/charts/sparkline';
import { cn } from '@/lib/cn';
import type { Units } from '@/modules/lifts/units';
import type { LiftSummaryDto } from '../types';
import { bestText, changeText, dayMonth, prDateText } from './format';
import { ArrowDown, MoveRight } from './icons';
import { ROW_FOCUS } from './parts';

/**
 * One lift on 2a (screen 2a .lift): name; change over 4 weeks with an arrow (said in words
 * too; never red for down: red is PRs only) and the last PR date; the sparkline of the last 8
 * logged days; the best estimated 1RM (or most reps) as the number. The row links to 2b.
 */
export function LiftRow({
  lift,
  units,
  today,
}: {
  lift: LiftSummaryDto;
  units: Units;
  today: string;
}) {
  const best = bestText(lift, units);
  const change = changeText(lift.change, lift.metric, units);
  const pr = lift.lastPrDate ? prDateText(lift.lastPrDate, today) : null;
  const Icon =
    change?.dir === 'up'
      ? TrendingUp
      : change?.dir === 'down'
        ? ArrowDown
        : change?.dir === 'flat'
          ? MoveRight
          : null;
  return (
    <Link
      href={`/progress/${lift.id}`}
      data-lift={lift.id}
      className={cn(
        'grid min-h-[64px] grid-cols-[minmax(0,1fr)_72px_76px] items-center gap-3 bg-surface px-[14px] py-2 text-left text-ink no-underline',
        ROW_FOCUS,
      )}
    >
      <div className="min-w-0">
        <div className="text-base leading-[1.2] font-bold [overflow-wrap:anywhere]">
          {lift.name}
        </div>
        <div className="mt-[3px] flex flex-wrap items-center gap-1 text-sm text-muted">
          {lift.stalledSince ? (
            <>
              <span
                data-stalled=""
                className="inline-flex min-h-[22px] items-center gap-[3px] rounded-full pr-2 pl-[6px] text-xs font-extrabold text-ink shadow-[inset_0_0_0_1.5px_var(--hairline)]"
              >
                <MoveRight size={14} />
                Stalled
              </span>
              <span>no PR since {dayMonth(lift.stalledSince, today)}</span>
            </>
          ) : null}
          {!lift.stalledSince && change ? (
            <span
              data-change={change.dir}
              className={cn(
                'inline-flex items-center gap-[2px]',
                (change.dir === 'up' || change.dir === 'new') && 'font-bold text-ink',
              )}
            >
              {Icon ? <Icon size={16} /> : null}
              <span aria-hidden="true">{change.text}</span>
              <span className="sr-only">{change.sr}</span>
            </span>
          ) : null}
          {!lift.stalledSince && pr ? (
            <span>
              {change ? '· ' : ''}
              {pr}
            </span>
          ) : null}
          {!lift.stalledSince && !change && !pr ? (
            <span>Last {dayMonth(lift.lastLogged, today)}</span>
          ) : null}
        </div>
      </div>
      <Sparkline values={lift.spark} />
      <div className="min-w-[64px] text-right">
        <span className="sr-only">{best.sr}</span>
        <span
          aria-hidden="true"
          className="font-display text-num-row leading-none font-extrabold whitespace-nowrap tabular-nums"
        >
          {best.value}
        </span>
        <small aria-hidden="true" className="mt-[2px] block text-xs text-muted">
          {best.unit}
        </small>
      </div>
    </Link>
  );
}
