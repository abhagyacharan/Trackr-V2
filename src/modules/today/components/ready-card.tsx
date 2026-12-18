'use client';

import * as React from 'react';
import { ChevronRight } from '@/components/icons';
import { Skeleton } from '@/components/ui/skeleton';
import { FOCUS } from '@/components/ui/styles';
import { cn } from '@/lib/cn';
import { clockTime } from '@/modules/activity/components/format';
import type { ReadyDto } from '@/modules/insights/types';
import { Clock } from './ready-icons';
import { MarkBox, ReadyMark } from './ready-mark';
import { ReadySheet } from './ready-sheet';
import { READY_LEVEL, READY_WORD, reasonParts } from './ready-text';

// 1a Ready to train (spec m7-insights §1; screens 1a `ready-*`, _app.js readyCard): last night's
// sleep, HRV and resting heart rate against your own normal, as one word and a three-step mark
// (3 filled = Well rested, 2 = Normal, 1 = Below your normal), so colour never carries the state.
// All states share plate blue. Only the filled state is a button: it opens 1g.

/** n of total as small plates (_app.js ticks); the count is also said in text beside it. */
function Ticks({ n, total, label }: { n: number; total: number; label: string }) {
  return (
    <span role="img" aria-label={label} className="mt-1 mb-[2px] flex flex-wrap gap-[3px]">
      {Array.from({ length: total }, (_, i) => (
        <i
          key={i}
          data-on={i < n || undefined}
          className={cn(
            'h-[14px] w-[10px] rounded-[3px]',
            i < n ? 'bg-act-fill' : 'shadow-[inset_0_0_0_1.5px_var(--hairline)]',
          )}
        />
      ))}
    </span>
  );
}

const CARD = 'flex w-full min-h-row items-center gap-3 rounded-md bg-surface py-3 pr-2 pl-[14px]';
const KICKER = 'text-xs font-bold text-muted';
const WORD = 'font-extrabold';
const WHY = 'text-sm text-muted';

// Whether the last Today seen had a Ready card: the loading skeleton shows the card's shape only
// for someone known to have sleep or heart data (unknown: no skeleton). Kept for the tab's life.
let lastHadReady = false;
/** Remember whether this user's Today had a Ready card (call when Today's data arrives). */
export function noteReady(had: boolean): void {
  lastHadReady = had;
}
/** Whether the loading skeleton should hold a place for the Ready card. */
export function readyExpected(): boolean {
  return lastHadReady;
}

/** The loading state: grey shapes in the card's layout (static, nothing loops). */
export function ReadyCardSkeleton({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" data-ready="loading" className={cn(CARD, className)}>
      <Skeleton className="size-tap flex-none self-start rounded-md" />
      <div className="grid min-w-0 flex-1 gap-[2px]">
        <Skeleton className="h-[12px] w-[96px]" />
        <Skeleton className="mt-1 h-[22px] w-[170px]" />
        <Skeleton className="mt-2 h-[12px] w-[92%]" />
        <Skeleton className="mt-[6px] h-[12px] w-[40%]" />
      </div>
    </div>
  );
}

export function ReadyCard({
  ready,
  date,
  offline,
  fetchedAt,
  timeZone,
  className,
}: {
  /** null: no sleep or heart grant, no card. */
  ready: ReadyDto | null;
  /** Today (floating), for the sheet's "Ready to train · Sun 13 Dec". */
  date: string;
  /** Today's status is offline: the card says "as of 07:40" (from `fetchedAt`). */
  offline: boolean;
  fetchedAt: string | null;
  timeZone: string;
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);
  if (!ready) return null;

  const asOf = offline && fetchedAt ? clockTime(fetchedAt, timeZone) : '';
  const kicker = (
    <span className={KICKER}>
      Ready to train
      {asOf ? <span className="font-semibold"> · as of {asOf}</span> : null}
    </span>
  );

  if (ready.state === 'history') {
    return (
      <div data-ready="history" className={cn(CARD, className)}>
        <MarkBox>
          <ReadyMark level={0} />
        </MarkBox>
        <div className="grid min-w-0 flex-1 gap-[2px]">
          {kicker}
          <span className={cn(WORD, 'text-base')}>
            Starts after {ready.need} nights ({ready.nights} so far)
          </span>
          <Ticks
            n={Math.min(ready.nights, ready.need)}
            total={ready.need}
            label={`${ready.nights} of ${ready.need} nights`}
          />
          <span className={WHY}>
            Wear your Fitbit to bed. Each morning is then set against your own normal.
          </span>
        </div>
      </div>
    );
  }

  if (ready.state === 'waiting') {
    return (
      <div data-ready="waiting" className={cn(CARD, className)}>
        <MarkBox className="text-act">
          <Clock />
        </MarkBox>
        <div className="grid min-w-0 flex-1 gap-[2px]">
          {kicker}
          <span className={cn(WORD, 'text-base')}>Waiting for last night&apos;s sleep</span>
          <span className={WHY}>
            Your Fitbit hasn&apos;t synced to Google yet. Opening the Fitbit app usually does it.
          </span>
        </div>
      </div>
    );
  }

  const parts = reasonParts(ready.metrics);
  return (
    <>
      <button
        type="button"
        data-ready={ready.word}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={cn(CARD, 'cursor-pointer text-left text-ink', FOCUS, className)}
      >
        <MarkBox>
          <ReadyMark level={READY_LEVEL[ready.word]} />
        </MarkBox>
        <span className="grid min-w-0 flex-1 gap-[2px]">
          {kicker}
          <span className={cn(WORD, 'text-lg')}>{READY_WORD[ready.word]}</span>
          {parts.length ? (
            <span className={WHY}>
              {parts.map((p, i) => (
                <React.Fragment key={p.key}>
                  {i > 0 ? ' · ' : null}
                  {p.kind === 'value' ? (
                    <>
                      {p.lead}&nbsp;
                      <b className="font-extrabold whitespace-nowrap text-ink">{p.value}</b> (
                      {p.normal})
                    </>
                  ) : (
                    p.text
                  )}
                </React.Fragment>
              ))}
            </span>
          ) : null}
        </span>
        <ChevronRight className="flex-none text-muted" />
      </button>
      <ReadySheet open={open} onOpenChange={setOpen} ready={ready} date={date} />
    </>
  );
}
