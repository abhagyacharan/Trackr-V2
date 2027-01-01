'use client';

import * as React from 'react';
import Link from 'next/link';
import { TZDate } from '@date-fns/tz';
import { format } from 'date-fns';
import { ChevronRight } from '@/components/icons';
import { Skeleton } from '@/components/ui/skeleton';
import { useToday } from '@/modules/offline/use-today';
import type { Units } from '@/modules/lifts/units';
import { ROW_FOCUS } from '@/modules/progress/components/parts';
import { todayIn } from '@/modules/today/dates';
import { formatDay } from '@/modules/today/format-date';
import { useTodayDate } from '@/modules/today/use-today-date';
import { formatTotal } from '../summary';
import type { WorkoutRow as Row } from '../types';

// An activity in a list (3a's last three and 3e; screens/_workouts.js pastRow): the name and when,
// then how long it took with what came of it. A PR is said in words, not by its colour alone. The
// whole row opens its summary (3d).

/** The profile's units and time zone, and today there, from the Today read (works offline). */
export function useProfile(): { units: Units; timeZone: string; today: string } {
  const device = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const deviceToday = useTodayDate(todayIn('UTC'), device);
  const profile = useToday(deviceToday).data?.profile;
  const timeZone = profile?.timeZone ?? device;
  return { units: profile?.units ?? 'kg', timeZone, today: todayIn(timeZone) };
}

/** "32 min", "1 h 04". */
export function formatLength(ms: number): string {
  const min = Math.round(ms / 60_000);
  const h = Math.floor(min / 60);
  return h ? `${h} h ${String(min % 60).padStart(2, '0')}` : `${min} min`;
}

/** Under this age a date says no year: in January last month's would all carry one. */
const YEAR_AFTER_MS = 300 * 86_400_000;

/** "Today, 17:31", "Fri 11 Dec, 07:10": its date, and when it started in the profile's zone. */
export function whenText(
  w: Pick<Row, 'date' | 'startedAt'>,
  today: string,
  timeZone: string,
): string {
  const old = Date.parse(today) - Date.parse(w.date) > YEAR_AFTER_MS;
  const day = w.date === today ? 'Today' : formatDay(w.date, 'short', old ? today : undefined);
  return `${day}, ${format(new TZDate(new Date(w.startedAt), timeZone), 'HH:mm')}`;
}

/** Under the time: weights "19 sets · 3,605 kg · 1 PR", the others their average heart rate. */
function facts(w: Row, units: Units): { text: string; pr?: true }[] {
  if (w.kind !== 'weights') return w.avgBpm === null ? [] : [{ text: `avg ${w.avgBpm} bpm` }];
  if (w.sets === 0) return [{ text: 'No sets' }];
  return [
    { text: `${w.sets} ${w.sets === 1 ? 'set' : 'sets'}` },
    ...(w.totalG > 0 ? [{ text: `${formatTotal(w.totalG, units)} ${units}` }] : []),
    ...(w.prs > 0 ? [{ text: `${w.prs} ${w.prs === 1 ? 'PR' : 'PRs'}`, pr: true as const }] : []),
  ];
}

const LIST = 'grid gap-[2px] overflow-hidden rounded-md';

export function WorkoutRows({ items, label }: { items: readonly Row[]; label: string }) {
  const { units, timeZone, today } = useProfile();
  return (
    <ul aria-label={label} className={LIST}>
      {items.map((w) => {
        const under = facts(w, units);
        return (
          <li key={w.id} className="bg-surface">
            <Link
              href={`/activity/${w.id}`}
              data-workout={w.id}
              className={`flex min-h-row items-center gap-3 px-4 py-2 text-ink no-underline ${ROW_FOCUS}`}
            >
              <span className="min-w-0 flex-1">
                <span className="block leading-[1.25] font-bold [overflow-wrap:anywhere]">
                  {w.title}
                </span>
                <span className="mt-[2px] block text-sm text-muted">
                  {whenText(w, today, timeZone)}
                </span>
              </span>
              <span className="max-w-[60%] text-right">
                <span className="block font-display text-num-row leading-none font-extrabold whitespace-nowrap tabular-nums">
                  {formatLength(w.activeMs)}
                </span>
                {under.length ? (
                  // Each fact stays whole; a long line breaks between them.
                  <small className="mt-[2px] block text-xs text-muted">
                    {under.map((f, i) => (
                      <React.Fragment key={f.text}>
                        {i ? ' · ' : null}
                        <span className="whitespace-nowrap">
                          {f.pr ? <b className="text-pr">{f.text}</b> : f.text}
                        </span>
                      </React.Fragment>
                    ))}
                  </small>
                ) : null}
              </span>
              <ChevronRight className="shrink-0 text-muted" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function WorkoutRowsSkeleton({ rows }: { rows: number }) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading activities" className={LIST}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex min-h-[64px] items-center gap-3 bg-surface px-4 py-2">
          <div className="flex-1">
            <Skeleton className="h-[14px] w-[110px]" />
            <Skeleton className="mt-2 h-[11px] w-[150px]" />
          </div>
          <Skeleton className="h-[26px] w-[72px]" />
        </div>
      ))}
    </div>
  );
}
