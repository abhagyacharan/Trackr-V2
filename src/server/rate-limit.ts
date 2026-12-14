// In-memory fixed-window limiter for the app's own endpoints (/api/today, /api/sync), keyed by
// user id. Trackr runs as one app instance (decisions 2026-12-14), so memory is enough; Better
// Auth's limits stay in the database.

export type Limiter = {
  /** Counts one request for `key`; ok false once `limit` is reached inside the window. */
  take(key: string): { ok: true } | { ok: false; retryAfterS: number };
};

export function createLimiter(opts: {
  limit: number;
  windowMs: number;
  now?: () => number;
}): Limiter {
  const now = opts.now ?? Date.now;
  const windows = new Map<string, { start: number; count: number }>();
  let lastSweep = now();

  return {
    take(key) {
      const t = now();
      // Drop finished windows now and then so the map stays small.
      if (t - lastSweep > opts.windowMs * 10) {
        for (const [k, w] of windows) if (t - w.start >= opts.windowMs) windows.delete(k);
        lastSweep = t;
      }
      let w = windows.get(key);
      if (!w || t - w.start >= opts.windowMs) {
        w = { start: t, count: 0 };
        windows.set(key, w);
      }
      if (w.count >= opts.limit) {
        return {
          ok: false,
          retryAfterS: Math.max(1, Math.ceil((w.start + opts.windowMs - t) / 1000)),
        };
      }
      w.count += 1;
      return { ok: true };
    },
  };
}
