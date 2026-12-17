import { cn } from '@/lib/cn';
import type { ActivityDayDto, HealthGrants } from '../types';
import {
  NO_GRANTS,
  bedWake,
  dayTitle,
  distanceUnit,
  durationShort,
  durationSpoken,
  formatInt,
  formatValue,
  wokeDay,
  type Units,
} from './format';

// The chosen day under 3a's chart (screen 3a .dayc): its four numbers, the night that ended
// that day (M6 "Night": bed → wake, asleep, resting heart rate, HRV; only what is granted, the
// whole line left out when neither is) and, on a gym day, the lifts logged that day. "Gym day"
// is said in words, so the chart's ink square is never the only sign. Its text swaps in place
// when another bar is chosen.

const VAL = 'mr-[3px] font-display text-lg font-extrabold text-act';

/** The day card's "Night" line; null when neither sleep nor heart is granted. */
export function NightLine({
  day,
  today,
  grants,
  timeZone,
}: {
  day: ActivityDayDto;
  today: string;
  grants: HealthGrants;
  timeZone: string;
}) {
  if (!grants.sleep && !grants.heart) return null;
  const times = grants.sleep ? bedWake(day, timeZone) : null;
  let when: string | null = null;
  if (times) when = `${times}, woke ${wokeDay(day.date, today)}`;
  else if (grants.sleep && day.sleepMin == null) when = 'No night recorded';
  return (
    <div data-night="" className="mt-3 border-t-2 border-background pt-3">
      <p className="text-sm">
        <b>Night</b>
        {when ? <span className="text-muted"> · {when}</span> : null}
      </p>
      <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
        {grants.sleep ? (
          <span>
            {day.sleepMin == null ? (
              <b className={VAL}>–</b>
            ) : (
              <>
                <b aria-hidden="true" className={VAL}>
                  {durationShort(day.sleepMin)}
                </b>
                <span className="sr-only">{durationSpoken(day.sleepMin)} </span>
              </>
            )}
            asleep
          </span>
        ) : null}
        {grants.heart ? (
          <>
            <span>
              <b className={VAL}>{day.restingHr == null ? '–' : formatInt(day.restingHr)}</b>
              bpm resting
            </span>
            <span>
              <b className={VAL}>{day.hrvMs == null ? '–' : formatInt(day.hrvMs)}</b>
              ms HRV
            </span>
          </>
        ) : null}
      </p>
    </div>
  );
}

export function DayCard({
  day,
  today,
  units,
  grants = NO_GRANTS,
  timeZone = 'UTC',
  className,
}: {
  day: ActivityDayDto;
  today: string;
  units: Units;
  grants?: HealthGrants;
  /** The profile's time zone: bed and wake times read in it. */
  timeZone?: string;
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
            <b className={VAL}>{v}</b>
            {u}
          </span>
        ))}
      </p>
      <NightLine day={day} today={today} grants={grants} timeZone={timeZone} />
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
