'use client';

import * as React from 'react';
import { cn } from '@/lib/cn';

/** Often enough that no second is skipped or late to the eye; a render happens only on a change. */
const TICK_MS = 250;

function subscribe(onChange: () => void): () => void {
  const id = window.setInterval(onChange, TICK_MS);
  // Back from the background, where timers stop: right at once.
  document.addEventListener('visibilitychange', onChange);
  window.addEventListener('pageshow', onChange);
  return () => {
    window.clearInterval(id);
    document.removeEventListener('visibilitychange', onChange);
    window.removeEventListener('pageshow', onChange);
  };
}

/**
 * A value worked out from the current time, kept current. Nothing is counted: `read` gets the
 * time and answers from saved times, so a remount, a locked phone or a long background changes
 * nothing. The component renders again only when the value does.
 */
export function useClock<T extends string | boolean>(read: (nowMs: number) => T): T {
  const get = () => read(Date.now());
  return React.useSyncExternalStore(subscribe, get, get);
}

/**
 * A running clock's text. The display font has no tabular figures, so each digit sits in a cell
 * as wide as the widest one: the clock changes in place.
 */
export function ClockText({ read, label }: { read: (nowMs: number) => string; label: string }) {
  const text = useClock(read);
  return (
    <span role="timer" aria-label={`${label} ${text}`} data-clock={text}>
      <span aria-hidden="true" className="whitespace-nowrap">
        {[...text].map((c, i) =>
          c === ':' ? (
            <span key={i}>:</span>
          ) : (
            <span key={i} className="inline-block w-[.485em] text-center">
              {c}
            </span>
          ),
        )}
      </span>
    </span>
  );
}

/** Ten hours and more no longer fit the phone at the largest size. */
const LONG = '10:00:00'.length;

/** The big clock: 112 px, a step smaller from ten hours on. */
export function BigClock({ read, label }: { read: (nowMs: number) => string; label: string }) {
  const long = useClock((now) => read(now).length >= LONG);
  return (
    <span className={cn('block font-display font-extrabold', long ? 'text-2xl' : 'text-3xl')}>
      <ClockText read={read} label={label} />
    </span>
  );
}
