import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { StreakDto } from '../types';

// 2a's last 8 weeks (screen 2a, _app.js weeksStrip): a met week is a coloured plate (red,
// blue, yellow, green in turn), a missed week an empty outline, this week a dashed plate
// filling done / target. Each week has its words for screen readers. No motion (2a notes).

/** Plate colours in turn: red, blue, yellow, green (each a token). Shared with StreakCard. */
export const PLATE_FILLS = ['fill-pr-fill', 'fill-act-fill', 'fill-accent', 'fill-good'];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "26 Oct" from 2026-10-26. */
export function weekLabel(start: string): string {
  const [, m, d] = start.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}

/** The words a screen reader says for one week. */
export function weekText(
  w: StreakDto['last8'][number],
  thisWeek: { done: number; target: number },
): string {
  if (w.state === 'now') return `This week, ${thisWeek.done} of ${thisWeek.target} so far`;
  return `Week of ${weekLabel(w.start)}, ${w.state}`;
}

export function WeeksStrip({ streak, className }: { streak: StreakDto; className?: string }) {
  const { target } = streak;
  const done = streak.thisWeek.done;
  const fillH = target > 0 ? (44 * Math.min(done, target)) / target : 0;
  // met weeks take the plate colours in turn: a week's colour is the number of met weeks before it
  const colours = streak.last8.map(
    (_, i) => streak.last8.slice(0, i).filter((w) => w.state === 'met').length,
  );

  return (
    <ol aria-label="Last 8 weeks" className={cn('mt-3 grid grid-cols-8 gap-[6px]', className)}>
      {streak.last8.map((w, i) => {
        let plate: ReactNode;
        if (w.state === 'now') {
          plate = (
            <>
              <rect
                x={2}
                y={1}
                width={16}
                height={42}
                rx={4}
                fill="none"
                className="stroke-accent"
                strokeWidth={2}
                strokeDasharray="4 3"
              />
              {fillH > 0 ? (
                <rect
                  data-fill=""
                  x={1}
                  y={44 - fillH}
                  width={18}
                  height={fillH}
                  rx={4}
                  className="fill-accent"
                />
              ) : null}
            </>
          );
        } else if (w.state === 'met') {
          plate = (
            <>
              <rect
                x={1}
                y={0}
                width={18}
                height={44}
                rx={4}
                className={PLATE_FILLS[colours[i] % PLATE_FILLS.length]}
              />
              <rect x={8} y={5} width={4} height={34} rx={2} className="fill-bore" />
            </>
          );
        } else {
          plate = (
            <rect
              x={2}
              y={1}
              width={16}
              height={42}
              rx={4}
              fill="none"
              className="stroke-hairline"
              strokeWidth={2}
            />
          );
        }
        return (
          <li
            key={w.start}
            data-state={w.state}
            className="grid justify-items-center gap-[6px] text-day-letter font-bold whitespace-nowrap text-muted"
          >
            <span className="sr-only">{weekText(w, { done, target })}</span>
            <svg viewBox="0 0 20 44" aria-hidden="true" className="block h-[44px] w-[20px]">
              {plate}
            </svg>
            <span aria-hidden="true">{w.state === 'now' ? 'This wk' : weekLabel(w.start)}</span>
          </li>
        );
      })}
    </ol>
  );
}
