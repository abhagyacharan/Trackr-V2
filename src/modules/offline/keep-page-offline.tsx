'use client';

import * as React from 'react';
import { usePathname } from 'next/navigation';
import { warmPages } from './register-sw';

/**
 * Keeps a server-rendered page's saved copy current for offline opening (Settings' sub-pages):
 * `also` (more pages, such as the split's days) when it shows, and the page itself again when
 * the user leaves it, so a change made here is in the copy that opens offline later.
 * Production and online only (warmPages); renders nothing.
 */
export function KeepPageOffline({ also = [] }: { also?: readonly string[] }) {
  const path = usePathname();
  const key = also.join(' ');
  React.useEffect(() => {
    if (key) warmPages(key.split(' '));
  }, [key]);
  React.useEffect(() => () => warmPages([path]), [path]);
  return null;
}
