import * as React from 'react';
import Link from 'next/link';
import { Plus } from '@/components/icons';
import { cn } from '@/lib/cn';
import { FOCUS } from '@/components/ui/styles';
import { Tabs, type TabKey } from './tabs';

export type AppShellProps = {
  active: TabKey;
  /** Desktop only: content of the 400 px left panel, between the wordmark and the tabs. */
  panel?: React.ReactNode;
  /** The round + beside the island (phone). Off in M0. */
  showPlus?: boolean;
  children: React.ReactNode;
};

// The rubber floor: faint flecks, behind content only (two gradients of different size).
const RUBBER: React.CSSProperties = {
  backgroundColor: 'var(--background)',
  backgroundImage:
    'radial-gradient(var(--fleck) 1px, transparent 1.4px), radial-gradient(var(--fleck) 1px, transparent 1.4px)',
  backgroundSize: '13px 13px, 19px 19px',
  backgroundPosition: '0 0, 7px 9px',
};

/**
 * The logo's small-size cut (docs/design/logo/trackr): the streak's bar with a red and a blue plate
 * and this week's plate three-quarters full. Decorative: the word "Trackr" always sits beside it.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="4 36 248 184" aria-hidden="true" className={cn('block shrink-0', className)}>
      <rect x={4} y={119} width={248} height={18} rx={9} className="fill-muted" />
      <rect x={20} y={36} width={56} height={184} rx={14} className="fill-pr-fill" />
      <rect x={86} y={36} width={56} height={184} rx={14} className="fill-act-fill" />
      <rect
        x={157.5}
        y={41.5}
        width={45}
        height={173}
        rx={8.5}
        fill="none"
        strokeWidth={11}
        className="stroke-accent"
      />
      <path
        d="M152 82H208V206A14 14 0 0 1 194 220H166A14 14 0 0 1 152 206Z"
        className="fill-accent"
      />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'flex items-center gap-2 font-display text-xl leading-none font-black tracking-[.01em] uppercase',
        className,
      )}
    >
      <LogoMark className="h-[22px] w-auto" />
      Trackr
    </div>
  );
}

/**
 * Phone: the page scrolls, with the fade and the floating tab island at the bottom.
 * Desktop (1024 px and up): a full-height 400 px panel on the left with the wordmark, `panel` and the tabs.
 */
export function AppShell({ active, panel, showPlus = false, children }: AppShellProps) {
  return (
    <div className="min-h-dvh lg:grid lg:h-dvh lg:grid-cols-[400px_1fr]">
      {/* desktop panel */}
      <aside
        className={cn(
          'hidden min-h-0 flex-col overflow-hidden bg-surface px-8 pt-8 pb-6 lg:flex',
          '[[data-theme=light]_&]:bg-well',
          // cards on the panel step one tone the other way so they stay visible
          '[&_[data-card]]:bg-well [[data-theme=light]_&_[data-card]]:bg-surface',
        )}
      >
        <Wordmark className="mb-8" />
        {panel}
        <nav aria-label="Main" className="mt-auto grid gap-1 pt-4">
          <Tabs active={active} layout="panel" />
        </nav>
      </aside>

      {/* content */}
      <main
        style={RUBBER}
        className={cn(
          'min-h-dvh px-4 pt-[calc(env(safe-area-inset-top)+var(--space-4))]',
          'pb-[calc(var(--dock)*2+env(safe-area-inset-bottom))]',
          'lg:min-h-0 lg:overflow-y-auto lg:px-[calc(var(--space-12)+var(--space-2))] lg:py-[calc(var(--space-8)+var(--space-2))]',
        )}
      >
        {children}
      </main>

      {/* phone: fade and island */}
      <div className="lg:hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 bottom-0 z-[calc(var(--z-dock)-1)] h-[calc(var(--dock)*2+env(safe-area-inset-bottom))] bg-[linear-gradient(transparent,var(--background)_62%)]"
        />
        <div className="fixed inset-x-3 bottom-[max(var(--space-6),env(safe-area-inset-bottom))] z-[var(--z-dock)] flex items-center gap-[10px]">
          <nav
            aria-label="Main"
            className="grid h-dock flex-1 grid-cols-4 items-center rounded-full bg-well px-[6px] shadow-[var(--shadow-float),inset_0_0_0_1px_var(--hairline)] [[data-theme=light]_&]:bg-surface"
          >
            <Tabs active={active} layout="island" />
          </nav>
          {showPlus ? (
            <Link
              href="/log"
              aria-label="Log an exercise"
              className={cn(
                'grid size-dock shrink-0 place-items-center rounded-full bg-accent text-on-accent no-underline',
                'shadow-[inset_0_0_0_1px_var(--accent-edge),var(--shadow-float)]',
                FOCUS,
              )}
            >
              <Plus size={28} strokeWidth={2.5} />
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}
