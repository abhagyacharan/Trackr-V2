// The addresses of 3c and 3d, and the switch between them without asking the server. Both pages
// render the same component (running-screen.tsx), which shows what the address says, so changing
// the address is enough: it works with no network, for a workout the server has never heard of,
// and a toast on screen (Undo) stays. Next keeps usePathname in step with replaceState.
import { workoutIdIn } from '@/modules/offline/constants';

export const NOW_HREF = '/activity/now';
export const ACTIVITY_HREF = '/activity';
export const HISTORY_HREF = '/activity/history';

export type WorkoutPlace = { kind: 'now' } | { kind: 'summary'; id: string };

/** What the address shows; null: neither page (the saved shell's own address). */
export function placeOf(pathname: string): WorkoutPlace | null {
  if (pathname === NOW_HREF) return { kind: 'now' };
  const id = workoutIdIn(pathname);
  return id === null ? null : { kind: 'summary', id };
}

/** From training to its summary; Back does not return to a screen with nothing running. */
export function showSummary(id: string): void {
  window.history.replaceState(null, '', `${ACTIVITY_HREF}/${id}`);
}

/** Back to training (Undo). */
export function showRunning(): void {
  window.history.replaceState(null, '', NOW_HREF);
}
