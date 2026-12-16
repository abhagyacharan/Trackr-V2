import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import type { ProgressDto } from '../types';

/** "Creatine: 6 of 7 days this week". */
export function habitWeekText(name: string, last7: readonly boolean[]): string {
  const n = last7.filter(Boolean).length;
  return `${name}: ${n} of 7 days this week`;
}

/**
 * 2a's habits this week (screen 2a .hab): each habit's last 7 days as squares (ticked green,
 * today ringed) and "x of 7". Shows the first `max`, then "Show all N" → 4d.
 * `inPanel`: on the desktop panel, where rows step to the well (data-card).
 */
export function HabitsWeek({
  habits,
  max,
  inPanel = false,
}: {
  habits: ProgressDto['habitsWeek'];
  max: number;
  inPanel?: boolean;
}) {
  const shown = habits.slice(0, max);
  return (
    <>
      <ul
        aria-label="Habits this week"
        className={cn(
          'grid gap-[2px] overflow-hidden rounded-md',
          inPanel ? 'bg-surface light:bg-well' : 'bg-background',
        )}
      >
        {shown.map((h) => {
          const n = h.last7.filter(Boolean).length;
          return (
            <li
              key={h.id}
              data-card={inPanel ? '' : undefined}
              className="grid min-h-[52px] grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 bg-surface px-[14px]"
            >
              <span className="sr-only">{habitWeekText(h.name, h.last7)}</span>
              <span aria-hidden="true" className="truncate text-sm font-semibold">
                {h.name}
              </span>
              <span aria-hidden="true" className="flex gap-1">
                {h.last7.map((on, d) => (
                  <i
                    key={d}
                    data-on={on ? '' : undefined}
                    className={cn(
                      'size-[14px] rounded-sm',
                      on ? 'bg-good' : 'shadow-[inset_0_0_0_1.5px_var(--hairline)]',
                      d === h.last7.length - 1 && 'shadow-[inset_0_0_0_1.5px_var(--ink)]',
                    )}
                  />
                ))}
              </span>
              <span aria-hidden="true" className="min-w-[44px] text-right text-sm font-bold">
                {n} of 7
              </span>
            </li>
          );
        })}
      </ul>
      {habits.length > max ? (
        <Button asChild variant="link" size="sm" className="mt-1 self-start">
          <Link href="/settings/habits" aria-label={`Show all ${habits.length} habits`}>
            Show all {habits.length}
          </Link>
        </Button>
      ) : null}
    </>
  );
}
