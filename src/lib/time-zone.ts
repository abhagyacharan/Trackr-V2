/** True when `s` is a time zone this runtime knows (IANA names such as `Europe/London`). */
export function isTimeZone(s: string): boolean {
  if (typeof s !== 'string' || s.length === 0 || s.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: s });
    return true;
  } catch {
    return false;
  }
}
