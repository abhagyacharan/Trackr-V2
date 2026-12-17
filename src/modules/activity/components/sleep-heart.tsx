'use client';

import * as React from 'react';
import { Check, X } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { AnimatedNumber } from '@/components/ui/number';
import { cn } from '@/lib/cn';
import { SectionHead } from '@/modules/progress/components/parts';
import type { ActivityDto, HealthDayValues, HealthGrants } from '../types';
import { CONNECT_HREF, ConnectButton } from './connect-card';
import {
  bedWake,
  durationLong,
  durationShort,
  durationSpoken,
  formatInt,
  hoursMinutes,
} from './format';

// 3a's "Sleep and heart" section (screen 3a M6: sleepTile, heartTiles, askTile, addCard): under
// the activity tiles, sleep last night (a wide tile: time asleep, bed → wake in the profile's
// time zone, the stage bar with its four stages named in text) and resting heart rate and HRV,
// each with its 7-day average. Phone: the sleep tile spans the row, the heart tiles share the
// next; desktop: one row, 2fr 1fr 1fr. Sleep and heart are separate scopes: each half shows
// "Not allowed on Google's page · Allow" on its own; a connection with neither shows one "Add
// sleep and heart rate" card. "Last night" is the night that ended today (its wake date): no
// fall back to an earlier one. Durations read as "7 hours 12 minutes" to screen readers.

const TILE = 'grid content-start rounded-md bg-surface px-[14px] py-3';
const WIDE = 'col-span-2 lg:col-span-1';
const NUM =
  'mt-[2px] block font-display text-head-desk leading-[1.05] font-extrabold whitespace-nowrap tabular-nums lg:text-2xl lg:leading-[var(--leading-2xl)]';
const SMALL = 'ml-[3px] font-body text-sm leading-none font-bold text-muted';

/** A duration shown "7 h 12" (or `long`: "7 h 12 m") and read "7 hours 12 minutes". */
export function Duration({ min, long = false }: { min: number; long?: boolean }) {
  return (
    <>
      <span aria-hidden="true">{long ? durationLong(min) : durationShort(min)}</span>
      <span className="sr-only">{durationSpoken(min)}</span>
    </>
  );
}

function AvgLine({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn('text-xs text-muted', className)}>{children}</span>;
}

/** The four stages, deep first (the prototype's order). */
const STAGES: readonly { key: keyof HealthDayValues; label: string; bar: string }[] = [
  { key: 'deepMin', label: 'Deep', bar: 'bg-act-fill' },
  { key: 'remMin', label: 'REM', bar: 'bg-act' },
  { key: 'lightMin', label: 'Light', bar: 'bg-act opacity-45' },
  { key: 'awakeMin', label: 'Awake', bar: 'bg-muted opacity-50' },
];

/** Sleep last night: the wide tile, or "No night recorded". */
export function SleepTile({
  night,
  avg,
  timeZone,
  stale = false,
  className,
}: {
  /** Today's (the wake date's) values. */
  night: HealthDayValues;
  /** The 7-day average of minutes asleep. */
  avg: number | null;
  timeZone: string;
  stale?: boolean;
  className?: string;
}) {
  const avgLine = (
    <AvgLine className="mt-1">
      {avg == null ? (
        'No 7-day average yet'
      ) : (
        <>
          avg <Duration min={avg} long /> · 7 days
        </>
      )}
    </AvgLine>
  );

  if (night.sleepMin == null) {
    return (
      <li data-tile="sleep" data-night="none" className={cn(TILE, WIDE, className)}>
        <span className="text-sm font-bold">Sleep last night</span>
        <span className="mt-[6px] block font-body text-lg leading-[var(--leading-lg)] font-bold text-muted">
          No night recorded
        </span>
        <span className="text-sm font-semibold text-muted">
          Wear your Fitbit to bed to see sleep here.
        </span>
        {avgLine}
      </li>
    );
  }

  const { h, m } = hoursMinutes(night.sleepMin);
  const times = bedWake(night, timeZone);
  const stages = STAGES.map((s) => ({ ...s, min: night[s.key] as number | null })).filter(
    (s): s is typeof s & { min: number } => s.min != null,
  );
  const said = `Sleep last night: ${durationSpoken(night.sleepMin)}${times ? `, ${times.replace(' → ', ' to ')}` : ''}`;
  return (
    <li data-tile="sleep" className={cn(TILE, WIDE, className)}>
      <span className="sr-only">{said}</span>
      <span aria-hidden="true" className="text-sm font-bold">
        Sleep last night
      </span>
      <span aria-hidden="true" className={cn(NUM, stale ? 'text-muted' : 'text-act')}>
        {h ? (
          <>
            <AnimatedNumber value={h} locales="en-GB" />
            <small className={SMALL}>h</small>{' '}
          </>
        ) : null}
        <AnimatedNumber value={m} locales="en-GB" />
        <small className={SMALL}>m</small>
      </span>
      {times ? (
        <span aria-hidden="true" className="text-sm font-semibold text-muted">
          {times}
        </span>
      ) : null}
      {stages.length ? (
        <>
          <div
            aria-hidden="true"
            data-stages=""
            className="mt-2 mb-[6px] flex h-[10px] gap-[2px] overflow-hidden rounded-full"
          >
            {stages.map((s) =>
              s.min > 0 ? (
                <span key={s.key} className={cn('block h-full', s.bar)} style={{ flex: s.min }} />
              ) : null,
            )}
          </div>
          <p className="flex flex-wrap gap-x-3 gap-y-[2px] text-xs font-semibold text-muted">
            {stages.map((s) => (
              <span key={s.key}>
                <b className="font-bold text-ink">{s.label}</b> <Duration min={s.min} />
              </span>
            ))}
          </p>
        </>
      ) : null}
      {avgLine}
    </li>
  );
}

/** Resting heart rate (bpm) and HRV (ms), today's with the 7-day average. */
export function HeartTiles({
  day,
  avg,
  stale = false,
}: {
  day: Pick<HealthDayValues, 'restingHr' | 'hrvMs'>;
  avg: { restingHr: number | null; hrvMs: number | null };
  stale?: boolean;
}) {
  const tiles = [
    { key: 'restingHr', label: 'Resting heart rate', unit: 'bpm' },
    { key: 'hrvMs', label: 'HRV', unit: 'ms' },
  ] as const;
  return (
    <>
      {tiles.map(({ key, label, unit }) => {
        const v = day[key];
        const a = avg[key];
        return (
          <li key={key} data-tile={key} className={TILE}>
            <span className="sr-only">{`${label}: ${v == null ? 'no data yet' : `${formatInt(v)} ${unit}`}`}</span>
            <span aria-hidden="true" className="text-sm font-bold">
              {label}
            </span>
            <span aria-hidden="true" className={cn(NUM, stale ? 'text-muted' : 'text-act')}>
              {v == null ? (
                '–'
              ) : (
                <>
                  <AnimatedNumber value={v} locales="en-GB" />
                  <small className={SMALL}>{unit}</small>
                </>
              )}
            </span>
            <AvgLine>{a == null ? 'No 7-day average yet' : `avg ${formatInt(a)} · 7 days`}</AvgLine>
          </li>
        );
      })}
    </>
  );
}

/** "Not allowed on Google's page · Allow": a scope the person unticked. */
export function AskTile({
  what,
  allowName,
  offline = false,
  className,
}: {
  what: string;
  /** The Allow button's accessible name ("Allow sleep on Google"). */
  allowName: string;
  offline?: boolean;
  className?: string;
}) {
  return (
    <li
      data-tile="ask"
      className={cn(
        'flex items-center justify-between gap-3 rounded-md bg-surface px-[14px] py-3',
        className,
      )}
    >
      <div>
        <span className="text-sm font-bold">{what}</span>
        <p className="text-sm text-muted">Not allowed on Google&apos;s page.</p>
      </div>
      {offline ? (
        <Button variant="secondary" size="sm" disabled aria-label={allowName}>
          Allow
        </Button>
      ) : (
        <Button variant="secondary" size="sm" asChild>
          <a href={CONNECT_HREF} aria-label={allowName}>
            Allow
          </a>
        </Button>
      )}
    </li>
  );
}

/** A connection with neither sleep nor heart (made before M6): one card to add both. */
export function AddSleepHeartCard({
  offline = false,
  className,
}: {
  offline?: boolean;
  className?: string;
}) {
  return (
    <div
      data-card="add-sleep-heart"
      className={cn('flex flex-col gap-3 rounded-md bg-surface px-4 py-5', className)}
    >
      <div>
        <h3 className="text-lg leading-[var(--leading-lg)] font-extrabold">
          Add sleep and heart rate
        </h3>
        <p className="mt-1 text-sm text-muted">
          Trackr can also read your sleep, resting heart rate and HRV, one value a day each, to show
          next to your gym days.
        </p>
      </div>
      <ul className="grid gap-2 text-sm">
        <li className="flex items-center gap-2">
          <Check size={18} className="text-act" />
          Sleep each night: time asleep, stages, bed and wake times
        </li>
        <li className="flex items-center gap-2">
          <Check size={18} className="text-act" />
          Resting heart rate and HRV, once a day
        </li>
        <li className="flex items-center gap-2 text-muted">
          <X size={18} />
          Never heart rate through the day
        </li>
      </ul>
      <ConnectButton offline={offline}>Allow on Google</ConnectButton>
      <p className="-mt-2 text-center text-xs text-muted">
        {offline ? 'Allowing needs the internet.' : 'Same Google account. Your synced days stay.'}
      </p>
    </div>
  );
}

/** The whole section, from the read's grants, today's values and the 7-day averages. */
export function SleepHeart({
  grants,
  today,
  avg7,
  timeZone,
  stale = false,
  offline = false,
  className,
}: {
  grants: HealthGrants;
  /** Today's values (the night that ended today, today's heart values). */
  today: HealthDayValues;
  avg7: Pick<ActivityDto['avg7'], 'sleepMin' | 'restingHr' | 'hrvMs'>;
  timeZone: string;
  stale?: boolean;
  offline?: boolean;
  className?: string;
}) {
  const id = React.useId();
  const head = <SectionHead id={id} title="Sleep and heart" />;
  if (!grants.sleep && !grants.heart) {
    return (
      <section aria-labelledby={id} className={className}>
        {head}
        <AddSleepHeartCard offline={offline} />
      </section>
    );
  }
  return (
    <section aria-labelledby={id} className={className}>
      {head}
      <ul
        aria-label="Sleep and heart"
        data-stale={stale || undefined}
        className="grid grid-cols-2 gap-2 lg:grid-cols-[2fr_1fr_1fr]"
      >
        {grants.sleep ? (
          <SleepTile night={today} avg={avg7.sleepMin} timeZone={timeZone} stale={stale} />
        ) : (
          <AskTile
            what="Sleep"
            allowName="Allow sleep on Google"
            offline={offline}
            className={WIDE}
          />
        )}
        {grants.heart ? (
          <HeartTiles day={today} avg={avg7} stale={stale} />
        ) : (
          <AskTile
            what="Resting heart rate and HRV"
            allowName="Allow resting heart rate and HRV on Google"
            offline={offline}
            className={WIDE}
          />
        )}
      </ul>
    </section>
  );
}
