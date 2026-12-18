import { dayBests, type StatSet } from '@/modules/progress/lift-stats';
import { mean, median, round } from './median';
import type { HealthPoint, SleepLiftDto } from './types';

// "Sleep and this lift" (spec m7-insights §3). Pure.
//
// - e1RM only: null when no day of the lift has an e1RM best (a reps-only bodyweight lift, or
//   one only ever done for more than 12 reps).
// - Training days here are the days with an e1RM best (dayBests 'e1rm', value not null), oldest
//   first. A day D qualifies when it has at least 5 such days before it and a sleep value on D
//   (the night that ended on D). Its pct is (best / median of the previous 5 days' bests − 1)
//   × 100.
// - splitMin: the median sleep of the qualifying days, rounded to whole minutes. Longer half:
//   sleep ≥ splitMin; shorter half: below it.
// - 'shown' when each half has at least 6 days; else 'need' with have = qualifying days, need
//   12. Each half's pct is the mean of its days' pcts, one decimal. clear when the two shown
//   (rounded) pcts differ by 2 or more. basedOn = qualifying days.

export const TREND_DAYS = 5;
export const SLEEP_LIFT_MIN_HALF = 6;
export const SLEEP_LIFT_NEED = 12;
export const CLEAR_GAP_PCT = 2;

export function computeSleepLift(input: {
  sets: StatSet[];
  health: HealthPoint[];
}): SleepLiftDto | null {
  const days = dayBests(input.sets, 'e1rm').filter(
    (d): d is typeof d & { value: number } => d.value !== null,
  );
  if (days.length === 0) return null;

  const sleepByDate = new Map<string, number | null>();
  for (const h of input.health) sleepByDate.set(h.date, h.sleepMin);

  const qualifying: { sleep: number; pct: number }[] = [];
  days.forEach((d, i) => {
    if (i < TREND_DAYS) return;
    const sleep = sleepByDate.get(d.date);
    if (sleep == null) return;
    const trend = median(days.slice(i - TREND_DAYS, i).map((p) => p.value))!;
    qualifying.push({ sleep, pct: (d.value / trend - 1) * 100 });
  });

  const have = qualifying.length;
  const notYet: SleepLiftDto = { state: 'need', have, need: SLEEP_LIFT_NEED };
  if (have === 0) return notYet;

  const splitMin = round(median(qualifying.map((q) => q.sleep))!);
  const longer = qualifying.filter((q) => q.sleep >= splitMin);
  const shorter = qualifying.filter((q) => q.sleep < splitMin);
  if (longer.length < SLEEP_LIFT_MIN_HALF || shorter.length < SLEEP_LIFT_MIN_HALF) return notYet;

  const longerPct = round(mean(longer.map((q) => q.pct))!, 1);
  const shorterPct = round(mean(shorter.map((q) => q.pct))!, 1);
  return {
    state: 'shown',
    splitMin,
    longer: { pct: longerPct, days: longer.length },
    shorter: { pct: shorterPct, days: shorter.length },
    clear: round(Math.abs(longerPct - shorterPct), 1) >= CLEAR_GAP_PCT,
    basedOn: have,
  };
}
