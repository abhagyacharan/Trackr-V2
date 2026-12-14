'use client';

import * as React from 'react';
import { todayIn } from './dates';

/**
 * Today's date (YYYY-MM-DD) in the profile's time zone, kept current: checked every minute
 * and whenever the app comes back to the front (a phone left on Today overnight moves on).
 * The server's date is used until the page is live.
 */
export function useTodayDate(initial: string, timeZone: string): string {
  const subscribe = React.useCallback((onChange: () => void) => {
    const id = window.setInterval(onChange, 60_000);
    document.addEventListener('visibilitychange', onChange);
    window.addEventListener('focus', onChange);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onChange);
      window.removeEventListener('focus', onChange);
    };
  }, []);
  return React.useSyncExternalStore(
    subscribe,
    () => {
      try {
        return todayIn(timeZone);
      } catch {
        return initial;
      }
    },
    () => initial,
  );
}
