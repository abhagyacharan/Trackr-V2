'use client';

import { SummaryHeart } from '@/modules/workouts/components/summary-heart';
import type { HeartState, WorkoutSummary } from '@/modules/workouts/types';

// The kit's M8 section: the heart rate on a summary (screen 3d) in every state. A Push of 40
// minutes with a set every 5, Sunday 13 Dec 2026. The running bar is fixed to the page, so it is
// not here: app-shell.test.tsx and the e2e cover it.

const START = Date.parse('2026-12-13T17:31:00Z');
const at = (min: number) => new Date(START + min * 60_000).toISOString();
const BENCH = '01a2d133-0000-7000-8000-000000000001';
/** Up at each set, then down over the rest. */
const SERIES = Array.from(
  { length: 160 },
  (_, i) => 104 + Math.round(38 * Math.exp(-(i % 20) / 6)),
);

const SETS: WorkoutSummary['sets'] = Array.from({ length: 7 }, (_, i) => ({
  id: `01a2d133-0000-7000-8000-00000000001${i}`,
  exerciseId: BENCH,
  date: '2026-12-13',
  weightG: 60_000,
  reps: 8 - (i % 3),
  firstLog: false,
  loggedAt: at(5 * (i + 1)),
  prKind: i === 3 ? 'e1rm' : null,
}));

const summary = (state: HeartState): WorkoutSummary => {
  const read = state === 'full' || state === 'sparse';
  return {
    workout: {
      id: '01a2d133-0000-7000-8000-000000000000',
      kind: 'weights',
      date: '2026-12-13',
      startedAt: at(0),
      endedAt: at(40),
      pauses: [],
      title: 'Push',
      activeMs: 40 * 60_000,
      sets: SETS.length,
      totalG: 3_360_000,
      prs: 1,
      avgBpm: read ? 118 : null,
    },
    previous: null,
    ready: null,
    sets: SETS,
    exercises: [],
    heart: {
      state,
      avg: read ? 118 : null,
      max: read ? 142 : null,
      caloriesKcal: null,
      stepS: 15,
      series: state === 'full' ? SERIES : [],
    },
  };
};

const STATES: HeartState[] = ['full', 'sparse', 'waiting', 'missing', 'expired', 'none', 'denied'];

export function WorkoutKit({ H2 }: { H2: string }) {
  return (
    <section className="grid gap-3">
      <h2 className={H2}>Heart rate on a summary</h2>
      {STATES.map((s) => (
        <div key={s}>
          <p className="text-sm font-bold text-muted">{s}</p>
          <SummaryHeart
            summary={summary(s)}
            units="kg"
            timeZone="Europe/London"
            offline={false}
            refreshing={false}
            onRefresh={async () => undefined}
          />
        </div>
      ))}
    </section>
  );
}
