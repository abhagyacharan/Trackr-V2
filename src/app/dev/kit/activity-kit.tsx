'use client';

import * as React from 'react';
import { BarChart, type Bar } from '@/components/charts/bar-chart';
import { ActivityChart } from '@/modules/activity/components/activity-chart';
import { ActivityTiles } from '@/modules/activity/components/activity-tiles';
import { ConnectCard } from '@/modules/activity/components/connect-card';
import { DayCard } from '@/modules/activity/components/day-card';
import type { ActivityDayDto } from '@/modules/activity/types';

// The kit's M3 sections (screen 3a): the bar chart, today's tiles, the chart card with the
// chosen day, and the connect card in its states. Sunday 13 Dec 2026.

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

const DAYS: ActivityDayDto[] = STEPS.map((s, i) => {
  const date = new Date(Date.UTC(2026, 10, 14 + i)).toISOString().slice(0, 10);
  const steps = i === 29 ? 8412 : i === 12 ? null : s;
  return {
    date,
    steps,
    activeMinutes: steps == null ? null : Math.round(steps / 180),
    caloriesKcal: steps == null ? null : 1900 + Math.round(steps / 20),
    distanceM: steps == null ? null : Math.round(steps * 0.73),
    sleepMin: null,
    inBedMin: null,
    deepMin: null,
    lightMin: null,
    remMin: null,
    awakeMin: null,
    sleepStart: null,
    sleepEnd: null,
    restingHr: null,
    hrvMs: null,
    gym: !!LIFTS[date] || i % 3 === 0,
    lifts: LIFTS[date] ?? (i % 3 === 0 ? ['Pull-ups', 'Barbell row'] : []),
  };
});
const AVG = { steps: 7521, activeMinutes: 38, caloriesKcal: 2290, distanceM: 5300 };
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
        <Sub>Access ended (stale), miles, one value missing</Sub>
        <ActivityTiles today={{ ...DAYS[28], caloriesKcal: null }} avg7={AVG} units="lb" stale />
      </section>

      <section className="grid gap-3">
        <h2 className={H2}>Activity chart and day card</h2>
        <ActivityChart days={DAYS} today={TODAY} avg7={AVG} units="kg" />
        <Sub>Day card: a rest day</Sub>
        <DayCard day={DAYS[27]} today={TODAY} units="kg" />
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
