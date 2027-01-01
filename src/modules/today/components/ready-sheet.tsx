'use client';

import Link from 'next/link';
import { Activity, Minus } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import type { ReadyDto, ReadyMetric } from '@/modules/insights/types';
import { formatDay } from '../format-date';
import { MarkBox, ReadyMark } from './ready-mark';
import { ArrowDown, ArrowUp, MoveRight } from './ready-icons';
import { ReadyStrip } from './ready-strip';
import {
  DIRECTION_WORD,
  METRIC_NAME,
  READY_LEVEL,
  READY_WORD,
  direction,
  spokenValue,
  stillCount,
  valueText,
} from './ready-text';
import { hoursMinutes } from '@/modules/activity/components/format';

// 1g Ready to train (spec m7-insights §1; screen 1g): the three values, your normal for each, the
// side in words with an arrow (the direction of the number, not good or bad), and a 14-day strip
// each. Read only: no primary action. A bottom sheet on the phone (Base UI Drawer, as 1b), a
// dialog on desktop (as 2c), through ResponsiveSheet.

const DIRECTION_ICON = { above: ArrowUp, normal: MoveRight, below: ArrowDown } as const;
const CHIP =
  'inline-flex items-center gap-1 rounded-full py-[2px] pr-2 pl-[6px] text-xs font-bold whitespace-nowrap text-ink shadow-[inset_0_0_0_1.5px_var(--hairline)] [&_svg]:size-[14px]';
const UNIT = 'mx-[2px] font-body text-sm font-bold text-muted';

/** Today's value as the prototype draws it: "5h40m", "31ms" with small units. */
function BigValue({ m, v }: { m: ReadyMetric; v: number }) {
  let body: React.ReactNode;
  if (m.key === 'sleep') {
    const { h, m: min } = hoursMinutes(v);
    body = (
      <>
        {h}
        <small className={UNIT}>h</small>
        {min}
        <small className={UNIT}>m</small>
      </>
    );
  } else {
    body = (
      <>
        {Math.round(v)}
        <small className={UNIT}>{m.key === 'hrv' ? 'ms' : 'bpm'}</small>
      </>
    );
  }
  return (
    <span className="font-display text-xl font-extrabold whitespace-nowrap text-act tabular-nums">
      <span className="sr-only">{spokenValue(m.key, v)}</span>
      <span aria-hidden="true">{body}</span>
    </span>
  );
}

function MetricRow({ m, metrics }: { m: ReadyMetric; metrics: readonly ReadyMetric[] }) {
  const dir = direction(m);
  const Icon = dir ? DIRECTION_ICON[dir] : Minus;
  const name = METRIC_NAME[m.key];
  const normal = m.normal !== null ? valueText(m.key, m.normal) : null;
  const others = stillCount(metrics, m.key);

  return (
    <div role="listitem" data-metric={m.key} className="bg-well px-[14px] pt-3 pb-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold">{name}</h3>
        <span className={CHIP}>
          <Icon />
          {dir ? DIRECTION_WORD[dir] : 'Not counted today'}
        </span>
      </div>
      {m.today === null ? (
        <>
          <p className="mt-1 text-base font-extrabold text-muted">Not recorded last night</p>
          {normal || others ? (
            <p className="mt-[2px] text-sm text-muted">
              {normal ? (
                <>
                  Your normal is <b className="font-extrabold text-ink">{normal}</b>.{' '}
                </>
              ) : null}
              {others ? `${others} still ${others.includes(' and ') ? 'count' : 'counts'}.` : null}
            </p>
          ) : null}
        </>
      ) : (
        <div className="mt-[2px] flex flex-wrap items-baseline gap-3">
          <BigValue m={m} v={m.today} />
          <span className="text-sm text-muted">
            {normal ? (
              <>
                your normal <b className="font-extrabold text-ink">{normal}</b>
              </>
            ) : (
              'your normal starts after 14 nights'
            )}
          </span>
        </div>
      )}
      <ReadyStrip metric={m} className="mt-2" />
    </div>
  );
}

export function ReadySheet({
  open,
  onOpenChange,
  ready,
  date,
  inActivity = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ready: Extract<ReadyDto, { state: 'ready' }>;
  date: string;
  /** Opened from Activity: no link to where you are. */
  inActivity?: boolean;
}) {
  const word = READY_WORD[ready.word];
  return (
    <ResponsiveSheet open={open} onOpenChange={onOpenChange} title="Ready to train">
      <div className="flex items-start gap-3 lg:pr-[40px]">
        <MarkBox>
          <ReadyMark level={READY_LEVEL[ready.word]} />
        </MarkBox>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-extrabold">{word}</h2>
          <p className="mt-[2px] text-sm text-muted">Ready to train · {formatDay(date)}</p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="-mt-[6px] text-base lg:hidden"
          onClick={() => onOpenChange(false)}
        >
          Close
        </Button>
      </div>
      <div
        role="list"
        aria-label="Last night against your normal"
        className="mt-4 grid gap-[2px] overflow-hidden rounded-md bg-surface"
      >
        {ready.metrics.map((m) => (
          <MetricRow key={m.key} m={m} metrics={ready.metrics} />
        ))}
      </div>
      <div className="mt-3 grid gap-1 text-xs text-muted">
        <p>
          Based on {ready.basedOn} {ready.basedOn === 1 ? 'night' : 'nights'}. Your normal is your
          middle value over the last 30 days.
        </p>
        <p aria-hidden="true" className="flex flex-wrap gap-x-4 gap-y-[2px]">
          <span>
            <i className="mr-[6px] inline-block h-[10px] w-[16px] rounded-[3px] bg-surface align-[-1px] shadow-[inset_0_0_0_1px_var(--hairline)]" />
            Normal range
          </span>
          <span>
            <i className="mr-[6px] inline-block w-[16px] border-t-[1.5px] border-dashed border-muted align-[3px]" />
            Your normal
          </span>
        </p>
      </div>
      {inActivity ? null : (
        <Button asChild variant="ghost" block className="mt-2">
          <Link href="/activity">
            <Activity />
            Sleep and heart in Activity
          </Link>
        </Button>
      )}
    </ResponsiveSheet>
  );
}
