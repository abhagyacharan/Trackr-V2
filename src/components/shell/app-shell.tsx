'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Plus } from '@/components/icons';
import { TrackrMotion } from '@/components/motion';
import { toast } from '@/components/ui/sonner';
import { FOCUS } from '@/components/ui/styles';
import { cn } from '@/lib/cn';
import { useWorkout } from '@/modules/offline/use-workouts';
import { RunBar } from '@/modules/workouts/components/run-bar';
import { Wordmark } from './wordmark';
import { TabNav, tabFromPath, type TabKey } from './tabs';

export { LogoMark, Wordmark } from './wordmark';

/** Where the + goes: Today opens 1d "Log an exercise" on `?add=1` (frozen contract, wp6). */
export const LOG_HREF = '/today?add=1';

/** 3c: no running bar (it is the activity) and, on the phone, no tab island. */
const NOW_PATH = '/activity/now';

/** The likely one: a start from a phone whose clock runs ahead. */
export const CLOCK_MESSAGE =
  "Your activity couldn't be saved: this phone's clock seems to be ahead. Check its time, then try again.";
export const REFUSED_MESSAGE =
  "A change to your activity couldn't be saved, so Trackr shows it as it was before. Your sets are safe.";

// The rubber floor: faint flecks, behind content only (two gradients of different size).
const RUBBER: React.CSSProperties = {
  backgroundColor: 'var(--background)',
  backgroundImage:
    'radial-gradient(var(--fleck) 1px, transparent 1.4px), radial-gradient(var(--fleck) 1px, transparent 1.4px)',
  backgroundSize: '13px 13px, 19px 19px',
  backgroundPosition: '0 0, 7px 9px',
};

/**
 * The signed-in shell, rendered once by the (tabs) layout so it stays mounted across tabs; the
 * active tab comes from the path. Phone: the page scrolls, with the fade, the floating tab island
 * and the round + at the bottom. Desktop (1024 px up): a fixed 400 px panel on the left with the
 * wordmark and the tabs; each page puts its own title and panel content between them with
 * `<ShellPanel>` (shell-panel.tsx). While an activity runs, every page but 3c has the bar that
 * leads back to it, and room to scroll clear of it.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const active = tabFromPath(pathname);
  const onNow = pathname === NOW_PATH;
  const { running, title, lastSetAt, refused, dismissRefused } = useWorkout();
  const bar = onNow ? null : running;

  // A change the server refused for good would otherwise go back without a word.
  React.useEffect(() => {
    if (!refused) return;
    toast.error(refused.error === 'invalid_date' ? CLOCK_MESSAGE : REFUSED_MESSAGE, {
      id: 'workout-refused',
      duration: 10_000,
    });
    dismissRefused();
  }, [refused, dismissRefused]);

  return (
    <TrackrMotion>
      <div
        data-shell=""
        className={cn(
          // the panel's slot for page content: below the wordmark, above the tabs
          '[--panel-top:calc(var(--space-8)*2+var(--text-xl))]',
          bar
            ? '[--panel-bottom:calc(var(--space-6)+var(--space-4)+var(--tap)*4+var(--space-1)*3+var(--row)+var(--space-4))]'
            : '[--panel-bottom:calc(var(--space-6)+var(--space-4)+var(--tap)*4+var(--space-1)*3)]',
          // toasts clear the bar too (phone)
          bar &&
            'max-lg:[&_.toaster]:[--toast-bottom:calc(max(var(--space-6),env(safe-area-inset-bottom))+var(--dock)+var(--row)+var(--space-6))]',
        )}
      >
        <ShellAside active={active} />

        <main
          style={RUBBER}
          className={cn(
            'min-h-dvh px-4 pt-[calc(env(safe-area-inset-top)+var(--space-4))]',
            bar
              ? 'pb-[calc(var(--dock)*2+var(--row)+var(--space-4)+env(safe-area-inset-bottom))]'
              : 'pb-[calc(var(--dock)*2+env(safe-area-inset-bottom))]',
            'lg:ml-[400px] lg:px-[calc(var(--space-12)+var(--space-2))] lg:py-[calc(var(--space-8)+var(--space-2))]',
          )}
        >
          {children}
        </main>

        {bar ? <RunBar workout={bar} title={title ?? ''} lastSetAt={lastSetAt} /> : null}
        {onNow ? null : <Island active={active} />}
      </div>
    </TrackrMotion>
  );
}

/** Desktop: the panel's frame (wordmark on top, tabs at the bottom). Hidden on the phone. */
function ShellAside({ active }: { active: TabKey | null }) {
  return (
    <aside
      data-shell-aside=""
      className="fixed inset-y-0 left-0 z-[var(--z-sticky)] hidden w-[400px] flex-col bg-surface px-8 pt-8 pb-6 lg:flex light:bg-well"
    >
      <Wordmark />
      <nav aria-label="Main" className="mt-auto grid gap-1 pt-4">
        <TabNav active={active} layout="panel" />
      </nav>
    </aside>
  );
}

/** Phone: the fade, then the floating island and the + at the bottom. */
function Island({ active }: { active: TabKey | null }) {
  return (
    <div className="lg:hidden" data-island="">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[calc(var(--z-dock)-1)] h-[calc(var(--dock)*2+env(safe-area-inset-bottom))] bg-[linear-gradient(transparent,var(--background)_62%)]"
      />
      <IslandBar
        active={active}
        className="fixed inset-x-3 bottom-[max(var(--space-6),env(safe-area-inset-bottom))] z-[var(--z-dock)]"
      />
    </div>
  );
}

/**
 * The tab island (about 80 % wide, four equal columns: icon 24 px over a one-line label) and the
 * round yellow + beside it, which opens Log an exercise. Positioned by the caller.
 */
export function IslandBar({
  active,
  label = 'Main',
  className,
}: {
  active: TabKey | null;
  /** The nav's accessible name (the kit's demo uses another, so landmarks stay unique). */
  label?: string;
  className?: string;
}) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <nav
        aria-label={label}
        className="grid h-dock min-w-0 flex-1 grid-cols-4 items-center gap-1 rounded-full bg-well px-[6px] shadow-[var(--shadow-float),inset_0_0_0_1px_var(--hairline)] light:bg-surface"
      >
        <TabNav active={active} layout="island" />
      </nav>
      <Link
        href={LOG_HREF}
        aria-label="Log an exercise"
        className={cn(
          'grid size-dock shrink-0 place-items-center rounded-full bg-accent text-on-accent no-underline',
          'shadow-[inset_0_0_0_1px_var(--accent-edge),var(--shadow-float)]',
          'transition-transform duration-fast ease-out active:scale-[.96]',
          FOCUS,
        )}
      >
        <Plus size={28} strokeWidth={2.5} />
      </Link>
    </div>
  );
}
