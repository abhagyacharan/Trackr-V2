import { parseCookies } from 'better-auth/cookies';
import { isTimeZone } from '@/lib/time-zone';

/** Cookie the auth pages set from the browser (`Intl...resolvedOptions().timeZone`). */
export const TZ_COOKIE = 'trackr_tz';

/** The time zone the browser sent at sign-up, if it is a real IANA zone; else `UTC`. */
export function timeZoneFromHeaders(headers: Headers | null | undefined): string {
  const cookie = headers?.get('cookie');
  if (!cookie) return 'UTC';
  const raw = parseCookies(cookie).get(TZ_COOKIE);
  if (!raw) return 'UTC';
  let value: string;
  try {
    value = decodeURIComponent(raw);
  } catch {
    return 'UTC';
  }
  return isTimeZone(value) ? value : 'UTC';
}
