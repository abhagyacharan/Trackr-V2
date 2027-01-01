import { describe, expect, it } from 'vitest';
import { heartCoverage, heartState } from './heart-state';

const START = Date.parse('2026-12-20T10:00:00Z');
const at = (s: number) => new Date(START + s * 1000).toISOString();
/** `steps` × 15 s long. */
const workout = (steps: number, pauses: { from: string; to: string | null }[] = []) => ({
  startedAt: at(0),
  endedAt: at(steps * 15),
  pauses,
});
const series = (...v: (number | null)[]) => v;
const first = (n: number, of: number) => Array.from({ length: of }, (_, i) => (i < n ? 120 : null));

describe('heartCoverage', () => {
  it('is the share of 15-second steps with a reading', () => {
    expect(heartCoverage(workout(4), series(90, null, 92, null))).toBe(0.5);
    expect(heartCoverage(workout(4), series(90, 91, 92, 93))).toBe(1);
  });

  it('counts a last, shorter step, and steps the series does not reach', () => {
    const w = { startedAt: at(0), endedAt: at(50), pauses: [] }; // 4 steps, the last 5 s
    expect(heartCoverage(w, series(90, 90, 90))).toBe(0.75);
    expect(heartCoverage(w, [])).toBe(0);
  });

  it('ignores readings past the end', () => {
    expect(heartCoverage(workout(2), series(null, 90, 91, 92, 93))).toBe(0.5);
  });

  it('leaves out steps wholly inside a pause, with or without a reading', () => {
    const paused = [{ from: at(15), to: at(45) }];
    expect(heartCoverage(workout(4, paused), series(90, null, null, 93))).toBe(1);
    expect(heartCoverage(workout(4, paused), series(null, 80, 80, 93))).toBe(0.5);
  });

  it('keeps a step only partly paused', () => {
    expect(heartCoverage(workout(2, [{ from: at(20), to: at(40) }]), series(90, null))).toBe(0.5);
  });

  it('is 0 when everything was paused', () => {
    expect(heartCoverage(workout(2, [{ from: at(0), to: at(30) }]), series(90, 90))).toBe(0);
  });
});

describe('heartState', () => {
  const now = new Date(START + 3 * 3_600_000);
  const base = {
    heartGranted: true as boolean | null,
    expired: false,
    workout: workout(10),
    readings: null,
    now,
  };
  const stored = (s: (number | null)[], avg: number | null = 120, complete = true) => ({
    avg,
    series: s,
    complete,
  });

  it('no connection is none, no heart scope is denied, whatever is stored', () => {
    const readings = stored(first(10, 10));
    expect(heartState({ ...base, heartGranted: null, readings })).toBe('none');
    expect(heartState({ ...base, heartGranted: false, readings })).toBe('denied');
  });

  it('is full from 60 % of the steps, sparse under it', () => {
    expect(heartState({ ...base, readings: stored(first(6, 10)) })).toBe('full');
    expect(heartState({ ...base, readings: stored(first(5, 10)) })).toBe('sparse');
    expect(heartState({ ...base, readings: stored(first(1, 10)) })).toBe('sparse');
  });

  it('is sparse with an average and no series', () => {
    expect(heartState({ ...base, readings: stored([]) })).toBe('sparse');
  });

  it('pauses do not count against it', () => {
    const w = workout(10, [{ from: at(75), to: at(150) }]);
    expect(heartState({ ...base, workout: w, readings: stored(first(3, 10)) })).toBe('full');
  });

  it('new times emptied what was stored: it waits again, however old', () => {
    const late = new Date(START + 30 * 86_400_000);
    expect(heartState({ ...base, readings: stored([], null, false), now: late })).toBe('waiting');
  });

  it('an ended connection: what can still be read needs a reconnect, what was read shows', () => {
    const state = (readings: ReturnType<typeof stored> | null, days: number) =>
      heartState({ ...base, expired: true, readings, now: new Date(START + days * 86_400_000) });
    expect(state(null, 1)).toBe('expired');
    expect(state(null, 2.5)).toBe('expired');
    expect(state(stored([], null, false), 30)).toBe('expired');
    expect(state(stored(first(10, 10)), 1)).toBe('full');
    expect(state(null, 4)).toBe('missing');
    expect(state(stored([], null), 2.5)).toBe('missing');
  });

  it('waits under 48 hours after the end, then is missing; an empty row is no reading', () => {
    const end = START + 150_000;
    const h48 = 48 * 3_600_000;
    for (const readings of [null, stored([], null), stored([null, null], null)]) {
      const state = (ms: number) => heartState({ ...base, readings, now: new Date(ms) });
      expect(state(end + h48 - 1)).toBe('waiting');
      expect(state(end + h48)).toBe('missing');
    }
  });

  it('waits while it runs', () => {
    const running = { ...workout(10), endedAt: null };
    expect(heartState({ ...base, workout: running })).toBe('waiting');
  });
});
