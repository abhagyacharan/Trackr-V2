// The cardio after the last set of a weight session, told apart from the sets by the heart rate
// alone (screen 3d, decisions 2027-01-02). Nothing to log. Plain numbers, no claim about fitness.
import { HEART_STEP_S } from './heart-state';
import type { WorkoutSummary } from './types';

const STEP_MS = HEART_STEP_S * 1000;
/** Shorter than this is a walk to the changing room. */
export const MIN_CARDIO_MS = 10 * 60_000;
/** The heart rate stays about this close to the stretch's average. */
const NEAR_BPM = 10;
/** A gap longer than this in the readings (or a pause) ends a stretch. */
const MAX_GAP_STEPS = 60 / HEART_STEP_S;

/** From and to in milliseconds after the workout's start; the mean in whole bpm. */
export type HeartPart = { from: number; to: number; avg: number };
export type HeartParts = { sets: HeartPart; cardio: HeartPart };

type Series = readonly (number | null)[];

function mean(series: Series, from: number, to: number): number | null {
  const read = series.slice(from, to + 1).filter((v) => v !== null);
  return read.length ? read.reduce((a, b) => a + b, 0) / read.length : null;
}

/** One odd reading does not end a stretch: each step as the middle one of itself and its neighbours. */
function smooth(series: Series): (number | null)[] {
  return series.map((v, i) => {
    if (v === null) return null;
    const near = [series[i - 1], v, series[i + 1]].filter((x) => x != null).sort((a, b) => a - b);
    return near.length === 3 ? near[1] : v;
  });
}

/** Without the way up and the way down: both ends are as close to the average as the rest. */
function trimmed(series: Series, line: Series, from: number, to: number) {
  for (;;) {
    const avg = mean(series, from, to)!;
    const far = (i: number) => line[i] === null || Math.abs(line[i] - avg) > NEAR_BPM;
    const before = to - from;
    while (from < to && far(from)) from++;
    while (to > from && far(to)) to--;
    // Without those ends the average moves a little, so look again.
    if (to - from === before) return { from, to, avg };
  }
}

/**
 * The sets (first to last) and the longest steady stretch after them: 10 minutes or more in which
 * the heart rate stays within about 10 bpm, and on average is at least what it was during the sets.
 * That last part keeps out sitting down with the clock still running, which is steady too. Null when
 * there is none, for other kinds, and without a heart rate line.
 */
export function heartParts({
  workout: w,
  sets,
  heart,
}: Pick<WorkoutSummary, 'workout' | 'sets' | 'heart'>): HeartParts | null {
  if (w.kind !== 'weights' || w.endedAt === null || heart.state !== 'full' || !sets.length) {
    return null;
  }
  const start = Date.parse(w.startedAt);
  const at = sets.map((s) => Date.parse(s.loggedAt) - start);
  const [first, last] = [Math.min(...at), Math.max(...at)];
  const pauses = w.pauses.map((p) => [
    Date.parse(p.from) - start,
    Date.parse(p.to ?? w.endedAt!) - start,
  ]);
  const series = heart.series.map((v, i) =>
    pauses.some(([from, to]) => i * STEP_MS >= from && i * STEP_MS < to) ? null : v,
  );
  const during = mean(series, Math.floor(first / STEP_MS), Math.floor(last / STEP_MS));
  if (during === null) return null;

  const line = smooth(series);
  let best: { from: number; to: number; avg: number } | null = null;
  let from = Math.ceil(last / STEP_MS);
  let read = -1; // the last step with a reading
  for (let i = from; i < line.length; i++) {
    const v = line[i];
    if (v === null) continue;
    if (read >= 0 && i - read > MAX_GAP_STEPS) from = i;
    read = i;
    // The stretch ending here starts after the last reading too far from this one.
    for (let k = i - 1; k >= from; k--) {
      const other = line[k];
      if (other !== null && Math.abs(other - v) > 2 * NEAR_BPM) from = k + 1;
    }
    while (line[from] === null) from++;
    if ((i + 1 - from) * STEP_MS < MIN_CARDIO_MS) continue;
    const found = trimmed(series, line, from, i);
    if ((found.to + 1 - found.from) * STEP_MS < MIN_CARDIO_MS || found.avg < during) continue;
    if (!best || found.to - found.from > best.to - best.from) best = found;
  }
  if (!best) return null;
  return {
    sets: { from: first, to: last, avg: Math.round(during) },
    cardio: {
      from: best.from * STEP_MS,
      to: Math.min((best.to + 1) * STEP_MS, Date.parse(w.endedAt) - start),
      avg: Math.round(best.avg),
    },
  };
}
