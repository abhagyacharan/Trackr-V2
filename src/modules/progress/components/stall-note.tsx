import Link from 'next/link';
import { Activity, ChevronRight } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { durationShort, durationSpoken } from '@/modules/activity/components/format';
import type { StallDto, StallKey, StallRow } from '@/modules/insights/types';
import type { Units } from '@/modules/lifts/units';
import { formatDay } from '@/modules/today/format-date';
import type { Metric } from '../types';
import { dayMonth, metricText } from './format';
import { MoveRight } from './icons';

/** "Based on 42 days" style line and the "as of" tail share this small text size. */
const N1 = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1, useGrouping: false });
const N0 = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });

/** "2–22 Nov" (one month) or "23 Nov–13 Dec". Floating dates, read as calendar days. */
export function windowLabel(from: string, to: string): string {
  const [a, b] = [dayMonth(from), dayMonth(to)];
  const [da, ma] = a.split(' ');
  const [, mb] = b.split(' ');
  return ma === mb ? `${da}–${b}` : `${a}–${b}`;
}

/** One changed value with its unit: { text: "6 h 20", sr: "6 hours 20 minutes" }. */
export function stallValue(key: StallKey, v: number): { text: string; sr: string } {
  switch (key) {
    case 'sleep':
      return { text: durationShort(v), sr: durationSpoken(v) };
    case 'sessions':
      return { text: N1.format(v), sr: `${N1.format(v)} a week` };
    case 'reps':
      return { text: N1.format(v), sr: `${N1.format(v)} reps` };
    case 'rhr':
      return { text: `${N0.format(v)} bpm`, sr: `${N0.format(v)} beats a minute` };
    case 'hrv':
      return { text: `${N0.format(v)} ms`, sr: `${N0.format(v)} milliseconds` };
    case 'steps':
      return { text: `${N0.format(v)} steps`, sr: `${N0.format(v)} steps` };
  }
}

function rowLabel(key: StallKey, liftName: string): string {
  switch (key) {
    case 'sleep':
      return 'Sleep, a night';
    case 'sessions':
      return `${liftName} sessions a week`;
    case 'reps':
      return 'Reps of your top set';
    case 'rhr':
      return 'Resting heart rate';
    case 'hrv':
      return 'HRV';
    case 'steps':
      return 'Steps a day';
  }
}

const SAME_WORDS: Record<StallKey, string> = {
  sleep: 'sleep',
  sessions: 'sessions a week',
  reps: 'reps of your top set',
  rhr: 'resting heart rate',
  hrv: 'HRV',
  steps: 'steps',
};

/** "HRV, steps and reps of your top set". */
export function sameText(keys: StallKey[]): string {
  const words = keys.map((k) => SAME_WORDS[k]);
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

export const STALL_ADVICE = 'A change of rep range or a lighter week often helps.';

/** The order of the "Checked:" line (screen 2b): Fitbit values first, then training. */
const CHECKED_ORDER: StallKey[] = ['sleep', 'rhr', 'hrv', 'steps', 'sessions', 'reps'];

/**
 * "Checked: sleep, resting heart rate, HRV, steps, sessions a week and reps of your top set, last
 * 3 weeks against the 3 before." from the rows that were checked (`same` when nothing changed);
 * empty when none were.
 */
export function checkedText(keys: readonly StallKey[]): string {
  const words = CHECKED_ORDER.filter((k) => keys.includes(k)).map((k) => SAME_WORDS[k]);
  if (!words.length) return '';
  const list =
    words.length === 1 ? words[0] : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
  return `Checked: ${list}, last 3 weeks against the 3 before.`;
}

/**
 * The nothing-changed lede, naming only what was checked: sleep only when its row was compared
 * (with Fitbit but under 7 nights in either window it was not).
 */
export function nothingText(same: readonly StallKey[]): string {
  return same.includes('sleep')
    ? 'Nothing in your sleep or training changed much.'
    : 'Nothing in your training changed much.';
}

function Row({ row, liftName }: { row: StallRow; liftName: string }) {
  const was = stallValue(row.key, row.before);
  const now = stallValue(row.key, row.now);
  return (
    <li className="grid min-h-tap grid-cols-[minmax(0,1fr)_auto] items-center gap-3 bg-well px-3 py-2 text-sm">
      <span className="font-bold">{rowLabel(row.key, liftName)}</span>
      <span className="inline-flex items-baseline gap-[6px] whitespace-nowrap">
        <span aria-hidden="true" className="font-semibold text-muted">
          {was.text}
        </span>
        <ChevronRight aria-hidden="true" size={14} className="self-center text-muted" />
        <span aria-hidden="true" className="font-extrabold">
          {now.text}
        </span>
        <span className="sr-only">
          , was {was.sr}, now {now.sr}
        </span>
      </span>
    </li>
  );
}

/**
 * 2b "No PR in 3 weeks" (screen 2b, M7 spec section 2): what changed between the last 21 days
 * and the 21 before, only past-threshold rows, in words and units. What was seen, never why.
 */
export function StallNote({
  stall,
  liftName,
  metric,
  units,
  today,
  asOf,
}: {
  stall: StallDto;
  liftName: string;
  metric: Metric;
  units: Units;
  today: string;
  /** "07:40" when offline and cached, else null. */
  asOf: string | null;
}) {
  const { changed, same, fitbit, basedOn, lastPr } = stall;
  const nothing = changed.length === 0;
  return (
    <section
      aria-label="No PR in 3 weeks"
      data-testid="stall-note"
      className="mt-3 rounded-md bg-surface p-4"
    >
      <div className="flex items-start gap-3">
        <MoveRight className="mt-[2px] shrink-0 text-muted" />
        <div>
          <h3 className="text-base leading-[var(--leading-base)] font-extrabold">
            No PR in 3 weeks
          </h3>
          <p className="text-sm text-muted">
            {lastPr
              ? `Last PR ${formatDay(lastPr.date, 'short', today)} · ${metricText(lastPr.value, metric, units)}`
              : 'No PR on record'}
            {asOf ? <span className="font-semibold"> · as of {asOf}</span> : null}
          </p>
        </div>
      </div>

      {nothing ? (
        <p className="mt-3 text-base leading-[var(--leading-base)]">{nothingText(same)}</p>
      ) : (
        <>
          <p className="mt-3 text-base leading-[var(--leading-base)]">
            What changed in the last 3 weeks, against the 3 before:
          </p>
          <div className="mt-3 overflow-hidden rounded-md bg-surface">
            <div
              aria-hidden="true"
              className="flex justify-between bg-surface px-3 py-1 text-xs font-bold text-muted"
            >
              <span>{windowLabel(stall.prev.from, stall.prev.to)}</span>
              <span>{windowLabel(stall.window.from, stall.window.to)}</span>
            </div>
            <ul className="grid gap-[2px]">
              {changed.map((r) => (
                <Row key={r.key} row={r} liftName={liftName} />
              ))}
            </ul>
          </div>
        </>
      )}
      {!nothing && same.length ? (
        <p className="mt-2 text-sm text-muted">About the same: {sameText(same)}.</p>
      ) : null}

      <p className="mt-3 border-t-2 border-background pt-3 text-base leading-[var(--leading-base)] font-bold">
        {STALL_ADVICE}
      </p>

      {fitbit ? null : (
        <Button
          asChild
          variant="ghost"
          className="mt-2 -ml-3 h-auto justify-start py-2 text-left whitespace-normal"
        >
          <Link href="/settings/google">
            <Activity className="text-act" />
            Connect Fitbit to see sleep and heart next to this
          </Link>
        </Button>
      )}

      <p className="mt-2 text-xs leading-[var(--leading-xs)] text-muted">
        {nothing && same.length ? `${checkedText(same)} ` : null}
        Based on {basedOn.days} days: {basedOn.liftDays} {liftName} days
        {fitbit ? ` and ${basedOn.nights} nights` : ''}.
      </p>
    </section>
  );
}
