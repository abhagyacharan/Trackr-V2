import { durationShort } from '@/modules/activity/components/format';
import type { SleepLiftDto } from '@/modules/insights/types';
import { Moon } from './icons';

const MINUS = '\u2212';

/** |v| to one decimal, the decimal only when it is not whole: "4", "1.6", "0.3". */
function magnitude(v: number): { r: number; text: string } {
  const r = Math.round(v * 10) / 10;
  const a = Math.abs(r);
  return { r, text: Number.isInteger(a) ? String(a) : a.toFixed(1) };
}

/**
 * "+4 %", "+1.6 %", "−0.3 %", "0 %": one decimal when it is not whole, as `clear` is decided on
 * one-decimal values (so the text, the bars and "a gap under 2 %" agree). The sign is part of
 * the text, not only the bar.
 */
export function pctText(v: number): string {
  const { r, text } = magnitude(v);
  return r > 0 ? `+${text} %` : r < 0 ? `${MINUS}${text} %` : '0 %';
}

/** "4 % above trend", "0.3 % below trend", "on trend"; `short` leaves out the second "trend". */
export function againstTrend(v: number, short = false): string {
  const { r, text } = magnitude(v);
  const tail = short ? '' : ' trend';
  return r > 0 ? `${text} % above${tail}` : r < 0 ? `${text} % below${tail}` : 'on trend';
}

function Ticks({ n, total }: { n: number; total: number }) {
  return (
    <span
      role="img"
      aria-label={`${n} of ${total} training days`}
      className="flex flex-wrap gap-[3px]"
    >
      {Array.from({ length: total }, (_, i) => (
        <i
          key={i}
          aria-hidden="true"
          className={
            i < n
              ? 'h-[14px] w-[10px] rounded-[3px] bg-act-fill'
              : 'h-[14px] w-[10px] rounded-[3px] shadow-[inset_0_0_0_1.5px_var(--hairline)]'
          }
        />
      ))}
    </span>
  );
}

function Bar({ label, sub, pct }: { label: string; sub: string; pct: number }) {
  const width = Math.min(Math.abs(pct) / 5, 1) * 50;
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_112px_56px] items-center gap-3 text-sm">
      <span>
        <b className="block font-bold">{label}</b>
        <span className="text-xs text-muted">{sub}</span>
      </span>
      <span
        aria-hidden="true"
        className="relative h-[22px] rounded-sm bg-well before:absolute before:-top-1 before:-bottom-1 before:left-1/2 before:ml-[-1px] before:w-[2px] before:bg-muted before:content-['']"
      >
        <i
          className={
            pct >= 0
              ? 'absolute top-1 bottom-1 left-1/2 rounded-r-[3px] bg-ink'
              : 'absolute top-1 right-1/2 bottom-1 rounded-l-[3px] bg-ink'
          }
          style={{ width: `${width}%` }}
        />
      </span>
      <span className="text-right font-display text-lg leading-none font-extrabold whitespace-nowrap tabular-nums">
        {pctText(pct)}
      </span>
    </li>
  );
}

/**
 * 2b "Sleep and this lift" (screen 2b, M7 spec section 3): top sets against the lift's own
 * trend, after your longer and shorter nights. Said first when there is no clear difference.
 * Renders nothing for a null insight (no sleep grant, or a reps-only lift).
 */
export function SleepLift({
  sleep,
  liftName,
  asOf,
}: {
  sleep: SleepLiftDto | null;
  liftName: string;
  /** "07:40" when offline and cached, else null. */
  asOf: string | null;
}) {
  if (!sleep) return null;
  const head = (
    <div className="flex items-start gap-3">
      <Moon className="mt-[2px] shrink-0 text-muted" />
      <div>
        <h3 className="text-base leading-[var(--leading-base)] font-extrabold">
          Sleep and this lift
        </h3>
        <p className="text-sm text-muted">
          Top sets against your own trend, by the night before
          {asOf ? <span className="font-semibold"> · as of {asOf}</span> : null}
        </p>
      </div>
    </div>
  );

  if (sleep.state === 'need') {
    const enough = sleep.have >= sleep.need;
    return (
      <section
        aria-label="Sleep and this lift"
        data-testid="sleep-lift"
        className="mt-3 rounded-md bg-surface p-4"
      >
        {head}
        <div className="mt-3 grid gap-2">
          <p className="text-base leading-[var(--leading-base)]">
            {enough
              ? `Not enough longer and shorter nights yet to compare (${sleep.have} training days so far)`
              : `Needs ${sleep.need} training days with sleep data (${sleep.have} so far)`}
          </p>
          {enough ? null : <Ticks n={sleep.have} total={sleep.need} />}
          <p className="text-sm text-muted">
            At least 6 after your longer nights and 6 after your shorter ones. Wear your Fitbit to
            bed on the nights before {liftName}.
          </p>
        </div>
      </section>
    );
  }

  const split = durationShort(sleep.splitMin);
  const { longer, shorter, clear } = sleep;
  return (
    <section
      aria-label="Sleep and this lift"
      data-testid="sleep-lift"
      className="mt-3 rounded-md bg-surface p-4"
    >
      {head}
      <p className="mt-3 text-base leading-[var(--leading-base)]">
        {clear ? (
          <>
            After your longer nights ({split}+) your top sets were{' '}
            <b className="font-extrabold">{againstTrend(longer.pct)}</b>; after shorter ones,{' '}
            <b className="font-extrabold">{againstTrend(shorter.pct, true)}</b>.
          </>
        ) : (
          <>
            <b className="font-extrabold">No clear difference.</b> After your longer nights ({split}
            +) your top sets were {againstTrend(longer.pct)}; after shorter ones,{' '}
            {againstTrend(shorter.pct, true)}.
          </>
        )}
      </p>
      <ul className="mt-3 grid gap-2">
        <Bar label="Longer nights" sub={`${split}+ · ${longer.days} days`} pct={longer.pct} />
        <Bar
          label="Shorter nights"
          sub={`under ${split} · ${shorter.days} days`}
          pct={shorter.pct}
        />
      </ul>
      <div
        aria-hidden="true"
        className="mt-2 grid grid-cols-[minmax(0,1fr)_112px_56px] gap-3 text-xs font-semibold text-muted"
      >
        <span />
        <span className="flex justify-between">
          <span>below</span>
          <span>trend</span>
          <span>above</span>
        </span>
        <span />
      </div>
      <p className="mt-2 text-xs leading-[var(--leading-xs)] text-muted">
        Based on {sleep.basedOn} training days. Trend: your previous 5 {liftName} days.
        {clear ? '' : ' A gap under 2 % counts as no clear difference.'}
      </p>
    </section>
  );
}
