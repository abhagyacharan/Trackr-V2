// A stand-in for next/navigation in the M8 screen tests (not a test file itself): usePathname
// follows history.replaceState, as Next's patched one does. Use: vi.mock('next/navigation',
// () => import('./running-nav.test-util')).
import * as React from 'react';

const listeners = new Set<() => void>();
const replace = window.history.replaceState.bind(window.history);
window.history.replaceState = (data, unused, url) => {
  replace(data, unused, url);
  for (const fn of listeners) fn();
};

/** What the server was asked for, when the page was rendered there. */
export const server = { pathname: '/activity/now' };
/** Client navigations asked for through the router. */
export const went: string[] = [];

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
export const usePathname = () =>
  React.useSyncExternalStore(
    subscribe,
    () => window.location.pathname,
    () => server.pathname,
  );

const router = {
  push: (to: string) => void went.push(to),
  replace: (to: string) => void went.push(to),
};
export const useRouter = () => router;
export const useSearchParams = () => new URLSearchParams();
export function notFound(): never {
  throw new Error('NEXT_NOT_FOUND');
}
