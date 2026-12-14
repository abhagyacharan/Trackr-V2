import { describe, expect, it } from 'vitest';
import { createLimiter } from './rate-limit';

describe('createLimiter', () => {
  it('allows `limit` requests a window per key, then answers with a retry time', () => {
    let t = 1_000_000;
    const l = createLimiter({ limit: 3, windowMs: 60_000, now: () => t });
    expect([l.take('a'), l.take('a'), l.take('a')].every((r) => r.ok)).toBe(true);
    t += 15_000;
    expect(l.take('a')).toEqual({ ok: false, retryAfterS: 45 });
    // Another key has its own window.
    expect(l.take('b').ok).toBe(true);
    // The next window starts fresh.
    t += 45_000;
    expect(l.take('a').ok).toBe(true);
  });

  it('forgets old windows', () => {
    let t = 0;
    const l = createLimiter({ limit: 1, windowMs: 1_000, now: () => t });
    expect(l.take('a').ok).toBe(true);
    t = 20_000;
    expect(l.take('b').ok).toBe(true);
    expect(l.take('a').ok).toBe(true);
  });
});
