'use client';

import * as React from 'react';
import { LineChart, type LinePoint } from '@/components/charts/line-chart';
import { Sparkline } from '@/components/charts/sparkline';
import { StreakCard } from '@/modules/progress/components/streak-card';
import { WeeksStrip } from '@/modules/progress/components/weeks-strip';
import { computeStreak } from '@/modules/progress/streak';

// The kit's M2 sections: the streak (1a's loaded bar, 2a's last 8 weeks) and the charts (2a's
// sparkline, 2b's line), in the states the prototypes draw. Sunday 13 Dec 2026, target 4.

const TODAY = '2026-12-13';

function week(monday: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(`${monday}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
}

const STREAKS = {
  none: computeStreak({ gymDates: [], today: TODAY, target: 4 }),
  met: computeStreak({
    gymDates: [...week('2026-11-23', 4), ...week('2026-11-30', 4), ...week('2026-12-07', 4)],
    today: TODAY,
    target: 4,
  }),
  missed: computeStreak({
    gymDates: [
      ...week('2026-10-26', 4),
      ...week('2026-11-09', 4),
      ...week('2026-11-23', 4),
      ...week('2026-11-30', 4),
      '2026-12-07',
      '2026-12-10',
      TODAY,
    ],
    today: TODAY,
    target: 4,
  }),
};

const BENCH: [string, number, boolean?, string?][] = [
  ['2026-09-14', 57.5],
  ['2026-09-17', 58.3],
  ['2026-09-24', 60, true],
  ['2026-10-01', 61.3, true],
  ['2026-10-08', 62.5, true],
  ['2026-10-15', 63.3, true],
  ['2026-10-26', 64.2, true],
  ['2026-11-05', 65, true],
  ['2026-11-16', 66.7, true],
  ['2026-11-19', 65.8],
  ['2026-11-23', 67.5, true],
  ['2026-11-30', 70, true, '60 × 5'],
  ['2026-12-07', 72.9, true, '62.5 × 5'],
];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const label = (d: string) => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
const POINTS: LinePoint[] = BENCH.map(([date, value, pr, detail]) => ({
  date,
  value,
  pr: !!pr,
  label: label(date),
  detail,
}));

function Sub({ children }: { children: React.ReactNode }) {
  return <p className="text-sm font-bold text-muted">{children}</p>;
}

export function ProgressKit({ H2 }: { H2: string }) {
  return (
    <>
      <section className="grid gap-3">
        <h2 className={H2}>Streak card</h2>
        <Sub>0 weeks</Sub>
        <StreakCard streak={STREAKS.none} />
        <Sub>Met this week (3 weeks)</Sub>
        <StreakCard streak={STREAKS.met} />
        <Sub>Compact</Sub>
        <StreakCard streak={STREAKS.missed} compact />
      </section>

      <section className="grid gap-3">
        <h2 className={H2}>Weeks strip</h2>
        <Sub>0 weeks</Sub>
        <div className="rounded-md bg-surface px-[14px] pt-3 pb-[10px]">
          <WeeksStrip streak={STREAKS.none} />
        </div>
        <Sub>Met this week</Sub>
        <div className="rounded-md bg-surface px-[14px] pt-3 pb-[10px]">
          <WeeksStrip streak={STREAKS.met} />
        </div>
        <Sub>Missed weeks</Sub>
        <div className="rounded-md bg-surface px-[14px] pt-3 pb-[10px]">
          <WeeksStrip streak={STREAKS.missed} />
        </div>
      </section>

      <section className="grid gap-3">
        <h2 className={H2}>Sparkline</h2>
        <div className="flex items-center gap-4 rounded-md bg-surface p-4">
          <Sparkline values={[64, 65, 67, 66, 68, 70, 70, 73]} />
          <Sparkline values={[78, 80, 81, 81, 82, 80, 81, 79]} />
          <Sparkline values={[44, 44]} />
          <Sparkline values={[60]} />
        </div>
      </section>

      <section className="grid gap-3">
        <h2 className={H2}>Line chart</h2>
        <Sub>PR days (tap, hover, or focus and use the arrows)</Sub>
        <div className="rounded-md bg-surface px-3 pt-3 pb-2">
          <LineChart
            points={POINTS}
            valueText={(v) => `${v} kg`}
            summary="Kit: best estimated 1RM per day, 3 months, from 57.5 to 72.9 kg"
          />
        </div>
        <Sub>Reps (bodyweight)</Sub>
        <div className="rounded-md bg-surface px-3 pt-3 pb-2">
          <LineChart
            points={[8, 8, 9, 9, 10, 10, 11, 11, 12].map((v, i) => ({
              date: `2026-${i < 5 ? 11 : 12}-${String(1 + i * 3).padStart(2, '0')}`,
              value: v,
              pr: i === 2 || i === 4 || i === 6 || i === 8,
              label: `day ${i + 1}`,
            }))}
            valueText={(v) => `${v} reps`}
            summary="Kit: most reps per day, from 8 to 12"
            integer
          />
        </div>
        <Sub>One point</Sub>
        <div className="rounded-md bg-surface px-3 pt-3 pb-2">
          <LineChart
            points={[POINTS[POINTS.length - 1]]}
            valueText={(v) => `${v} kg`}
            summary="Kit: one day"
          />
        </div>
      </section>
    </>
  );
}
