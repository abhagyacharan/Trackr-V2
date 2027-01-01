'use client';

import * as React from 'react';
import { BarChart, type Bar } from '@/components/charts/bar-chart';
import { ActivityChart } from '@/modules/activity/components/activity-chart';
import { ActivityTiles } from '@/modules/activity/components/activity-tiles';
import { ConnectCard } from '@/modules/activity/components/connect-card';
import { DayCard } from '@/modules/activity/components/day-card';
import { RestingTile, SleepHeart } from '@/modules/activity/components/sleep-heart';
import type { ActivityDayDto, HealthGrants } from '@/modules/activity/types';
import { BELOW, NO_HRV, WELL } from '@/modules/today/components/ready-fixtures';
import { ReadyTile } from '@/modules/today/components/ready-tile';

// The kit's M3 and M6 sections (screen 3a): the bar chart, today's tiles, sleep and heart in
// its states, the chart card (with the sleep and heart chips) and the chosen day with its Night
// line, and the connect card in its states. Sunday 13 Dec 2026.

const TODAY = '2026-12-13';
const STEPS = [
  6800, 8200, 5400, 9900, 7100, 4200, 6600, 10400, 7600, 5900, 8800, 6300, 3900, 7400, 9300, 6100,
  8700, 5600, 4800, 7900, 9800, 6900, 9210, 6120, 7480, 11204, 5830, 4390, 8412, 0,
];
const LIFTS: Record<string, string[]> = {
  '2026-12-07': ['Bench press', 'Overhead press', 'Dips'],
  '2026-12-10': ['Deadlift', 'Front squat', 'Walking lunge', 'Leg extension', 'Calf raise'],
  '2026-12-13': ['Push-ups', 'Incline dumbbell press'],
};

const SLEEP = [
  432, 384, 456, 354, 408, 486, 432, 420, 398, 445, 372, 401, 0, 415, 430, 389, 452, 366, 410, 425,
  440, 395, 432, 384, 456, 352, 408, 486, 418, 432,
];

/** Night i (ending on `date`): bed and wake in London time, stages that add up. */
function night(date: string, i: number) {
  const sleep = SLEEP[i] || null;
  if (sleep == null) {
    return {
      sleepMin: null,
      inBedMin: null,
      deepMin: null,
      lightMin: null,
      remMin: null,
      awakeMin: null,
      sleepStart: null,
      sleepEnd: null,
      restingHr: 60,
      hrvMs: 38,
    };
  }
  const deep = Math.round(sleep * 0.19);
  const rem = Math.round(sleep * 0.23);
  const end = new Date(`${date}T06:52:00Z`);
  const start = new Date(end.getTime() - (sleep + 20) * 60_000);
  return {
    sleepMin: sleep,
    inBedMin: sleep + 20,
    deepMin: deep,
    lightMin: sleep - deep - rem,
    remMin: rem,
    awakeMin: 20,
    sleepStart: start.toISOString(),
    sleepEnd: end.toISOString(),
    restingHr: 56 + (i % 6),
    hrvMs: 36 + (i % 8),
  };
}

const DAYS: ActivityDayDto[] = STEPS.map((s, i) => {
  const date = new Date(Date.UTC(2026, 10, 14 + i)).toISOString().slice(0, 10);
  const steps = i === 29 ? 8412 : i === 12 ? null : s;
  return {
    date,
    steps,
    activeMinutes: steps == null ? null : Math.round(steps / 180),
    caloriesKcal: steps == null ? null : 1900 + Math.round(steps / 20),
    distanceM: steps == null ? null : Math.round(steps * 0.73),
    ...night(date, i),
    gym: !!LIFTS[date] || i % 3 === 0,
    lifts: LIFTS[date] ?? (i % 3 === 0 ? ['Pull-ups', 'Barbell row'] : []),
  };
});
const AVG = {
  steps: 7521,
  activeMinutes: 38,
  caloriesKcal: 2290,
  distanceM: 5300,
  sleepMin: 418,
  restingHr: 59,
  hrvMs: 40,
};
const ALL: HealthGrants = { sleep: true, heart: true };
const TZ = 'Europe/London';
const WEEK: Bar[] = DAYS.slice(-7).map((d, i) => ({
  key: d.date,
  value: d.steps,
  gym: d.gym,
  label: ['M', 'T', 'W', 'T', 'F', 'S', 'S'][i],
}));

function Sub({ children }: { children: React.ReactNode }) {
  return <p className="text-sm font-bold text-muted">{children}</p>;
}

export function ActivityKit({ H2 }: { H2: string }) {
  const [sel, setSel] = React.useState<number | null>(6);
  return (
    <>
      <section className="grid gap-3">
        <h2 className={H2}>Bar chart</h2>
        <Sub>A week, today chosen (tap, or focus and use the arrows)</Sub>
        <div className="rounded-md bg-surface p-3">
          <BarChart
            bars={WEEK}
            selected={sel}
            onSelect={setSel}
            avg={7521}
            avgLabel="avg 7,521"
            summary="Kit: steps per day this week."
            describe={(i) => `${WEEK[i].key}: ${WEEK[i].value ?? 'no data'}`}
          />
        </div>
        <Sub>No day chosen, a day without data, no average</Sub>
        <div className="rounded-md bg-surface p-3">
          <BarChart
            bars={WEEK.map((b, i) => (i === 2 ? { ...b, value: null } : b))}
            selected={null}
            onSelect={() => {}}
            summary="Kit: steps, one day missing."
            describe={() => ''}
          />
        </div>
      </section>

      <section className="grid gap-3">
        <h2 className={H2}>Activity tiles</h2>
        <Sub>Today (km)</Sub>
        <ActivityTiles today={DAYS[29]} avg7={AVG} units="kg" />
        <Sub>With resting heart rate and Ready to train: six</Sub>
        <ActivityTiles today={DAYS[29]} avg7={AVG} units="kg">
          <RestingTile value={DAYS[29].restingHr} avg={AVG.restingHr} />
          <ReadyTile ready={BELOW} date={TODAY} />
        </ActivityTiles>
        <Sub>Ready to train: its other states</Sub>
        <ul className="grid grid-cols-2 gap-2 lg:grid-cols-3">
          <ReadyTile ready={WELL} date={TODAY} />
          <ReadyTile ready={NO_HRV} date={TODAY} />
          <ReadyTile ready={{ state: 'history', nights: 9, need: 14 }} date={TODAY} />
          <ReadyTile ready={{ state: 'waiting', keys: ['sleep'] }} date={TODAY} />
          <ReadyTile ready={{ state: 'waiting', keys: ['sleep'] }} date={TODAY} stale />
          <ReadyTile ready={null} date={TODAY} />
        </ul>
        <Sub>Access ended (stale), miles, one value missing</Sub>
        <ActivityTiles today={{ ...DAYS[28], caloriesKcal: null }} avg7={AVG} units="lb" stale />
      </section>

      <section className="grid gap-3">
        <h2 className={H2}>Sleep row</h2>
        <Sub>Both granted: last night</Sub>
        <SleepHeart grants={ALL} today={DAYS[29]} avg7={AVG} timeZone={TZ} />
        <Sub>No night recorded</Sub>
        <SleepHeart
          grants={ALL}
          today={{ ...DAYS[29], sleepMin: null, sleepStart: null, sleepEnd: null }}
          avg7={AVG}
          timeZone={TZ}
        />
        <Sub>Access ended (stale)</Sub>
        <SleepHeart grants={ALL} today={DAYS[28]} avg7={AVG} timeZone={TZ} stale />
        <Sub>Heart not allowed</Sub>
        <SleepHeart
          grants={{ sleep: true, heart: false }}
          today={DAYS[29]}
          avg7={AVG}
          timeZone={TZ}
        />
        <Sub>Sleep not allowed</Sub>
        <SleepHeart
          grants={{ sleep: false, heart: true }}
          today={DAYS[29]}
          avg7={AVG}
          timeZone={TZ}
        />
        <Sub>Neither granted (a connection from before M6)</Sub>
        <SleepHeart
          grants={{ sleep: false, heart: false }}
          today={DAYS[29]}
          avg7={AVG}
          timeZone={TZ}
        />
        <Sub>Neither granted, offline</Sub>
        <SleepHeart
          grants={{ sleep: false, heart: false }}
          today={DAYS[29]}
          avg7={AVG}
          timeZone={TZ}
          offline
        />
      </section>

      <section className="grid gap-3">
        <h2 className={H2}>Activity chart and day card</h2>
        <Sub>Sleep and heart granted: six in the metric menu</Sub>
        <ActivityChart days={DAYS} today={TODAY} avg7={AVG} units="kg" grants={ALL} timeZone={TZ} />
        <Sub>Activity only: three in the menu, no Night line</Sub>
        <ActivityChart days={DAYS} today={TODAY} avg7={AVG} units="kg" />
        <Sub>Day card: a rest day, with its night</Sub>
        <DayCard day={DAYS[27]} today={TODAY} units="kg" grants={ALL} timeZone={TZ} />
        <Sub>Day card: no night recorded, heart not allowed</Sub>
        <DayCard
          day={DAYS[12]}
          today={TODAY}
          units="kg"
          grants={{ sleep: true, heart: false }}
          timeZone={TZ}
        />
      </section>

      <section className="grid gap-3">
        <h2 className={H2}>Connect card</h2>
        <ConnectCard accessContact="access@trackr.example" />
        <Sub>Consent denied</Sub>
        <ConnectCard error="denied" accessContact="access@trackr.example" />
        <Sub>Offline, no access contact</Sub>
        <ConnectCard accessContact={null} offline />
      </section>
    </>
  );
}
