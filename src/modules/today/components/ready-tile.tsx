'use client';

import * as React from 'react';
import { ChevronRight } from '@/components/icons';
import { FOCUS } from '@/components/ui/styles';
import { cn } from '@/lib/cn';
import type { ReadyDto } from '@/modules/insights/types';
import { ReadyMark } from './ready-mark';
import { ReadySheet } from './ready-sheet';
import { READY_LEVEL, READY_TILE_WORD, tileReason } from './ready-text';

// 3a's sixth tile (screen 3a readyTile): Ready to train, in HRV's place. The 1a card's word and
// mark, what moved it, and the same sheet (1g) on a tap. It is Trackr's own, from your 30-day
// normal: Google does not share Fitbit's readiness score. Only an answer opens something; the
// count to 14 nights, the wait for last night and the dash are plain tiles.

const TILE =
  'grid h-full w-full content-between rounded-md bg-surface px-[14px] py-3 text-left text-ink';
// "Below normal" stays on one line on every phone: half the screen less the page's and the tile's
// padding, over the word's width in ems.
const NUM =
  'mt-1 block font-display text-[length:min(var(--text-num-row),calc((50vw-3rem)/5.3))] leading-[var(--leading-xl)] font-extrabold tabular-nums lg:text-head-desk lg:leading-[1.05]';
const WHY = 'flex items-center gap-[6px] text-xs text-muted';

function Still({ value, children }: { value: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className={TILE}>
      <span className="text-sm font-bold">Ready to train</span>
      <span className={cn(NUM, 'text-muted')}>{value}</span>
      <span className={WHY}>{children}</span>
    </div>
  );
}

export function ReadyTile({
  ready,
  date,
  stale = false,
  className,
}: {
  /** null: a copy kept from before this tile. */
  ready: ReadyDto | null;
  /** Today (floating), for the sheet. */
  date: string;
  /** Access ended: nothing new comes until Fitbit is reconnected. */
  stale?: boolean;
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);

  let body: React.ReactNode;
  if (ready?.state === 'ready') {
    body = (
      <>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
          className={cn(TILE, 'cursor-pointer', FOCUS)}
        >
          <span className="flex items-center justify-between">
            <span className="text-sm font-bold">Ready to train</span>
            <ChevronRight size={18} className="-mr-1 flex-none text-muted" />
          </span>
          <span className={cn(NUM, stale ? 'text-muted' : 'text-act')}>
            {READY_TILE_WORD[ready.word]}
          </span>
          <span className={WHY}>
            <span className="flex-none">
              <ReadyMark level={READY_LEVEL[ready.word]} size={18} />
            </span>
            {tileReason(ready.metrics)}
          </span>
        </button>
        <ReadySheet open={open} onOpenChange={setOpen} ready={ready} date={date} inActivity />
      </>
    );
  } else if (stale) {
    body = <Still value="–">Reconnect to see it</Still>;
  } else if (ready?.state === 'history') {
    body = (
      <Still
        value={
          <>
            {ready.nights}
            <small className="font-body text-sm leading-none font-bold">
              {' '}
              of {ready.need} nights
            </small>
          </>
        }
      >
        <span className="flex-none">
          <ReadyMark level={0} size={18} />
        </span>
        Learning your normal
      </Still>
    );
  } else if (ready) {
    body = <Still value="Waiting">Last night isn’t synced</Still>;
  } else {
    body = <Still value="–">Not synced yet</Still>;
  }

  return (
    <li
      data-tile="ready"
      data-ready={ready?.state === 'ready' ? ready.word : (ready?.state ?? 'none')}
      className={className}
    >
      {body}
    </li>
  );
}
