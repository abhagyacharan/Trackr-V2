// The words and numbers of the Ready to train card (1a) and sheet (1g), pure so they are tested
// on their own. Wording rules: spec m7-insights §5 (say what was seen, never why; every number
// with its unit and your normal next to it).
import { durationShort, durationSpoken } from '@/modules/activity/components/format';
import type { ReadyKey, ReadyMetric } from '@/modules/insights/types';

export type ReadyWord = 'well' | 'normal' | 'below';

/** The one word, the same on the card and at the top of the sheet. */
export const READY_WORD: Record<ReadyWord, string> = {
  well: 'Well rested',
  normal: 'Normal',
  below: 'Below your normal',
};

/** The word on 3a's tile: shorter, so it fits half a phone. */
export const READY_TILE_WORD: Record<ReadyWord, string> = { ...READY_WORD, below: 'Below normal' };

/** How many of the mark's three steps are filled: the shape repeats the word. */
export const READY_LEVEL: Record<ReadyWord, 1 | 2 | 3> = { well: 3, normal: 2, below: 1 };

/**
 * The waiting card's title from what it waits for (`keys`, the granted metrics; absent in older
 * cached copies, read as sleep): sleep when granted, else the heart readings.
 */
export function waitingTitle(keys: readonly ReadyKey[] | undefined): string {
  return !keys || keys.includes('sleep')
    ? "Waiting for last night's sleep"
    : "Waiting for last night's heart readings";
}

/** The waiting card's second line: what Trackr does about it (it asks again on each open). */
export const WAITING_NOTE = 'Not synced yet. Trackr checks again when you open Today.';

/** The sheet's row titles. */
export const METRIC_NAME: Record<ReadyKey, string> = {
  sleep: 'Sleep last night',
  hrv: 'HRV',
  rhr: 'Resting heart rate',
};

const SHORT_NAME: Record<ReadyKey, string> = { sleep: 'Sleep', hrv: 'HRV', rhr: 'Resting HR' };

/** "7 h 10", "42 ms", "57 bpm". */
export function valueText(key: ReadyKey, v: number): string {
  if (key === 'sleep') return durationShort(v);
  return `${Math.round(v)} ${key === 'hrv' ? 'ms' : 'bpm'}`;
}

/** The normal next to a value on the card: "7 h 10" for sleep, the bare number otherwise. */
function normalShort(key: ReadyKey, v: number): string {
  return key === 'sleep' ? durationShort(v) : String(Math.round(v));
}

/** What a screen reader says: "5 hours 40 minutes", "31 milliseconds", "58 beats per minute". */
export function spokenValue(key: ReadyKey, v: number): string {
  if (key === 'sleep') return durationSpoken(v);
  const n = Math.round(v);
  return key === 'hrv' ? `${n} milliseconds` : `${n} beats per minute`;
}

/** One part of the card's reasons line. */
export type ReasonPart =
  | { kind: 'value'; key: ReadyKey; lead: string; value: string; normal: string }
  | { kind: 'missing'; key: ReadyKey; text: string };

const LEAD: Record<ReadyKey, string> = { sleep: 'Slept', hrv: 'HRV', rhr: 'resting HR' };
const MISSING: Record<ReadyKey, string> = {
  sleep: 'no sleep recorded last night',
  hrv: 'no HRV last night',
  rhr: 'no resting HR last night',
};

/**
 * The card's line of reasons (1a prototype): the metrics that moved the word (above or below
 * their normal); when none did, every metric that counted. Then each metric with a normal but
 * no value today ("no HRV last night"). The first part says "your normal", the rest "normal".
 */
export function reasonParts(metrics: readonly ReadyMetric[]): ReasonPart[] {
  const counted = metrics.filter((m) => m.side !== null && m.today !== null && m.normal !== null);
  const moved = counted.filter((m) => m.side !== 'normal');
  const shown = moved.length ? moved : counted;
  const parts: ReasonPart[] = shown.map((m, i) => ({
    kind: 'value',
    key: m.key,
    lead: i === 0 && m.key === 'rhr' ? 'Resting HR' : LEAD[m.key],
    value: valueText(m.key, m.today!),
    normal: `${i === 0 ? 'your normal' : 'normal'} ${normalShort(m.key, m.normal!)}`,
  }));
  for (const m of metrics) {
    if (m.today === null && m.normal !== null) {
      const text = parts.length ? MISSING[m.key] : MISSING[m.key].replace(/^n/, 'N');
      parts.push({ kind: 'missing', key: m.key, text });
    }
  }
  return parts;
}

const MOVED: Record<ReadyKey, { up: string; down: string }> = {
  sleep: { up: 'Slept more', down: 'Slept less' },
  hrv: { up: 'HRV up', down: 'HRV down' },
  rhr: { up: 'resting HR up', down: 'resting HR down' },
};

/**
 * 3a's tile, one short line: the first two metrics away from their normal (the sheet has them
 * all); when none is, what was missing last night, then what it rests on.
 */
export function tileReason(metrics: readonly ReadyMetric[]): string {
  const moved = metrics.flatMap((m) => {
    const dir = direction(m);
    return dir === 'above' || dir === 'below'
      ? [MOVED[m.key][dir === 'above' ? 'up' : 'down']]
      : [];
  });
  if (moved.length) {
    const s = moved.slice(0, 2).join(', ');
    return s[0].toUpperCase() + s.slice(1);
  }
  const missing = metrics.find((m) => m.today === null && m.normal !== null);
  if (missing)
    return missing.key === 'sleep'
      ? 'No sleep recorded'
      : `No ${SHORT_NAME[missing.key]} last night`;
  if (metrics.every((m) => m.side === null)) return 'Learning your normal';
  const sleep = metrics.some((m) => m.key === 'sleep');
  if (sleep && metrics.length === 1) return 'From your sleep alone';
  if (!sleep) return 'From your heart alone';
  return 'All in your usual range';
}

/** The direction of the number against your normal (not good or bad); null when not counted. */
export function direction(m: ReadyMetric): 'above' | 'normal' | 'below' | null {
  if (m.side === null || m.today === null || m.normal === null) return null;
  if (m.side === 'normal') return 'normal';
  return m.today > m.normal ? 'above' : 'below';
}

export const DIRECTION_WORD = {
  above: 'Above your normal',
  normal: 'Normal',
  below: 'Below your normal',
} as const;

/** The other metrics that still count when one is missing: "Sleep and resting heart rate". */
export function stillCount(metrics: readonly ReadyMetric[], except: ReadyKey): string {
  const NOUN: Record<ReadyKey, string> = { sleep: 'sleep', hrv: 'HRV', rhr: 'resting heart rate' };
  const names = metrics
    .filter((m) => m.key !== except && direction(m) !== null)
    .map((m) => NOUN[m.key]);
  if (!names.length) return '';
  names[0] = names[0][0].toUpperCase() + names[0].slice(1);
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/**
 * The strip's text for screen readers: "Sleep, last 14 days (13 recorded), your normal 7 hours
 * 10 minutes, normal range 6 hours 25 minutes to 7 hours 55 minutes. Today 5 hours 40 minutes,
 * below your normal."
 */
export function stripSummary(m: ReadyMetric): string {
  const known = m.strip.filter((d) => d.value !== null).length;
  let s = `${SHORT_NAME[m.key]}, last ${m.strip.length} days (${known} recorded)`;
  if (m.normal !== null) s += `, your normal ${spokenValue(m.key, m.normal)}`;
  if (m.band) {
    s += `, normal range ${spokenValue(m.key, m.band[0])} to ${spokenValue(m.key, m.band[1])}`;
  }
  const today = m.strip.at(-1)?.value ?? null;
  if (today === null) return `${s}. Nothing recorded today.`;
  const dir = direction(m);
  return `${s}. Today ${spokenValue(m.key, today)}${dir ? `, ${DIRECTION_WORD[dir].toLowerCase()}` : ''}.`;
}
