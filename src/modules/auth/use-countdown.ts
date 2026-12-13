'use client';

import { useCallback, useEffect, useState } from 'react';

/** Whole seconds left; `start(n)` begins a new countdown. Ticks once a second. */
export function useCountdown(initial = 0) {
  const [until, setUntil] = useState<number | null>(null);
  const [left, setLeft] = useState(initial);

  const start = useCallback((seconds: number) => {
    setUntil(Date.now() + seconds * 1000);
    setLeft(Math.ceil(seconds));
  }, []);

  useEffect(() => {
    if (until === null) return;
    const tick = () => {
      const n = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setLeft(n);
      if (n === 0) setUntil(null);
    };
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [until]);

  return { left, start };
}
