'use client';

import * as React from 'react';

/**
 * For a sheet that is remounted per opening (`key={opens}`, so its state starts fresh): a sheet
 * that mounts already open skips its enter transition, so it would appear without sliding up.
 * This answers false for the first render of each opening and true from the next frame on, so
 * the sheet mounts closed and then opens, and the slide runs every time.
 *
 * `opens` is the counter that keys the sheet; `wanted` is "this sheet should be open now".
 * Closing needs no wait: `wanted` going false answers false at once, and the exit transition runs
 * on the same, still mounted, sheet.
 */
export function useOpenAfterMount(opens: number, wanted: boolean): boolean {
  const [armed, setArmed] = React.useState(0);
  React.useEffect(() => {
    const frame = requestAnimationFrame(() => setArmed(opens));
    return () => cancelAnimationFrame(frame);
  }, [opens]);
  return wanted && armed === opens;
}
