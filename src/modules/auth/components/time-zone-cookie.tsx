'use client';

import { useEffect } from 'react';

/**
 * Sets `trackr_tz` from the browser's time zone, before any sign-up or Google call, so the
 * server's user-create hook can give the new profile that zone. Renders nothing.
 */
export function TimeZoneCookie() {
  useEffect(() => {
    try {
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (!zone) return;
      const secure = window.location.protocol === 'https:' ? '; Secure' : '';
      document.cookie = `trackr_tz=${encodeURIComponent(zone)}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
    } catch {
      // No Intl: the server falls back to UTC.
    }
  }, []);
  return null;
}
