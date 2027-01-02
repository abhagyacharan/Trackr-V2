import { describe, expect, it } from 'vitest';
import { setDto, vid } from '@/modules/offline/fixtures.test-util';
import { heartParts } from './steady-cardio';
import type { WorkoutRow, WorkoutSummary } from './types';

const START = Date.parse('2026-12-14T18:00:00Z');
const iso = (min: number) => new Date(START + min * 60_000).toISOString();

/** `line`: [minutes, bpm] one after the other; four readings a minute, two bpm up and down. */
function session(
  line: [number, number | null][],
  setsAt: number[] = [5, 20, 40],
  over: Partial<WorkoutRow> = {},
  state: WorkoutSummary['heart']['state'] = 'full',
): Pick<WorkoutSummary, 'workout' | 'sets' | 'heart'> {
  const series = line.flatMap(([min, bpm]) =>
    Array.from({ length: min * 4 }, (_, i) => (bpm === null ? null : bpm + (i % 2 ? 2 : -2))),
  );
  const workout: WorkoutRow = {
    id: vid(),
    kind: 'weights',
    date: '2026-12-14',
    startedAt: iso(0),
    endedAt: iso(series.length / 4),
    pauses: [],
    title: 'Full body',
    activeMs: 0,
    sets: setsAt.length,
    totalG: 0,
    prs: 0,
    avgBpm: null,
    ...over,
  };
  return {
    workout,
    sets: setsAt.map((min) => setDto({ exerciseId: 'x', loggedAt: iso(min) })),
    heart: { state, avg: null, max: null, caloriesKcal: null, stepS: 15, series },
  };
}
const minutes = (p: { from: number; to: number } | undefined) =>
  p && [p.from / 60_000, p.to / 60_000];

describe('heartParts', () => {
  it('finds the steady stretch after the last set, without the way up and down', () => {
    const s = session([
      [42, 110],
      [3, 128],
      [15, 150],
      [4, 120],
    ]);
    const parts = heartParts(s)!;
    expect(minutes(parts.sets)).toEqual([5, 40]);
    expect(parts.sets.avg).toBe(110);
    expect(minutes(parts.cardio)).toEqual([45, 60]);
    expect(parts.cardio.avg).toBe(150);
  });

  it('leaves out the last of the way up and the first of the way down', () => {
    const s = session([[42, 110], [1, 136], [15, 150], [1, 136], [4, 110]]); // prettier-ignore
    const { cardio } = heartParts(s)!;
    expect(minutes(cardio)).toEqual([43, 58]);
    expect(cardio.avg).toBe(150);
  });

  it('needs 10 minutes', () => {
    expect(heartParts(session([[45, 110], [9, 150], [5, 100]]))).toBeNull(); // prettier-ignore
    expect(heartParts(session([[45, 110], [10, 150], [5, 100]]))).not.toBeNull(); // prettier-ignore
  });

  it('sitting down with the clock on is steady too, and is not cardio', () => {
    expect(heartParts(session([[42, 120], [30, 85]]))).toBeNull(); // prettier-ignore
  });

  it('intervals are not steady', () => {
    const line: [number, number][] = [[42, 110]];
    for (let i = 0; i < 8; i++) line.push([2, 165], [2, 130]);
    expect(heartParts(session(line))).toBeNull();
  });

  it('one odd reading or a short gap does not end it; a long gap or a pause does', () => {
    const at = (over: (series: (number | null)[]) => void, w: Partial<WorkoutRow> = {}) => {
      const s = session([[45, 110], [14, 150]], undefined, w); // prettier-ignore
      over(s.heart.series);
      return heartParts(s);
    };
    expect(minutes(at((v) => (v[52 * 4] = 90))?.cardio)).toEqual([45, 59]);
    expect(minutes(at((v) => v.fill(null, 208, 211))?.cardio)).toEqual([45, 59]);
    expect(at((v) => v.fill(null, 208, 216))).toBeNull();
    expect(at(() => {}, { pauses: [{ from: iso(51), to: iso(53) }] })).toBeNull();
  });

  it('a line that drifts up slowly stays one stretch', () => {
    const drift = Array.from({ length: 20 }, (_, i) => [1, 140 + i * 0.7] as [number, number]);
    expect(minutes(heartParts(session([[42, 110], ...drift]))?.cardio)).toEqual([42, 62]);
  });

  it('nothing for other kinds, without sets, while it runs, or without a line', () => {
    const line: [number, number][] = [[42, 110], [15, 150]]; // prettier-ignore
    expect(heartParts(session(line, undefined, { kind: 'running' }))).toBeNull();
    expect(heartParts(session(line, []))).toBeNull();
    expect(heartParts(session(line, undefined, { endedAt: null }))).toBeNull();
    expect(heartParts(session(line, undefined, {}, 'sparse'))).toBeNull();
    expect(heartParts(session([[60, null]]))).toBeNull();
  });
});
