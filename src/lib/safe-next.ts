const FALLBACK = '/today';
const BASE = 'http://trackr.invalid';

/**
 * The `next` redirect target, only if it is a same-origin absolute path (`/today?x=1`).
 * Anything else (`//evil.com`, `/\evil`, `https://x`, control characters) gives `/today`.
 */
export function safeNext(raw: string | null | undefined): string {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 2048) return FALLBACK;
  if (!raw.startsWith('/') || raw.startsWith('//')) return FALLBACK;
  if (raw.includes('\\')) return FALLBACK;
  // Browsers drop tabs and newlines inside URLs, so `/\t/evil.com` would become `//evil.com`.
  if (/[\u0000-\u001f\u007f\s]/.test(raw)) return FALLBACK;
  try {
    const url = new URL(raw, BASE);
    if (url.origin !== BASE) return FALLBACK;
    return url.pathname + url.search + url.hash;
  } catch {
    return FALLBACK;
  }
}
