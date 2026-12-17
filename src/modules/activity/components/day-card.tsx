import { cn } from '@/lib/cn';
import type { ActivityDayDto } from '../types';
import { dayTitle, distanceUnit, formatValue, type Units } from './format';

// The chosen day under 3a's chart (screen 3a .dayc): its four numbers and, on a gym day, the
// lifts logged that day. "Gym day" is said in words, so the chart's ink square is never the only
// sign. Its text swaps in place when another bar is chosen.

export function DayCard({
  day,
  today,
  units,
  className,
}: {
  day: ActivityDayDto;
  today: string;
  units: Units;
  className?: string;
}) {
  const vals: [string, string][] = [
    [formatValue('steps', day.steps, units), 'steps'],
    [formatValue('activeMinutes', day.activeMinutes, units), 'active min'],
    [formatValue('caloriesKcal', day.caloriesKcal, units), 'kcal'],
    [formatValue('distanceM', day.distanceM, units), distanceUnit(units)],
  ];
  return (
    <section
      aria-label="Chosen day"
      data-day={day.date}
      className={cn('rounded-md bg-surface p-4', className)}
    >
      <p className="font-bold">{dayTitle(day.date, today)}</p>
      <p className="mt-[6px] flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
        {vals.map(([v, u]) => (
          <span key={u}>
            <b className="mr-[3px] font-display text-lg font-extrabold text-act">{v}</b>
            {u}
          </span>
        ))}
      </p>
      <p className="mt-3 border-t-2 border-background pt-3 text-sm">
        {day.gym ? (
          <>
            <b>Gym day</b>
            {day.lifts.length ? (
              <span className="text-muted"> · {day.lifts.join(', ')}</span>
            ) : null}
          </>
        ) : (
          <span className="text-muted">No lifts logged</span>
        )}
      </p>
    </section>
  );
}
