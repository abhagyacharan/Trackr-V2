'use client';

import { createContext, useContext, useState, type MouseEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { Activity, Calendar, SlidersHorizontal, TrendingUp, ICON_SIZE } from '@/components/icons';
import { usePillTransition } from '@/components/motion';
import { FOCUS } from '@/components/ui/styles';
import { cn } from '@/lib/cn';

export type TabKey = 'today' | 'progress' | 'activity' | 'settings';

export const TABS: { key: TabKey; label: string; href: string; Icon: typeof Calendar }[] = [
  { key: 'today', label: 'Today', href: '/today', Icon: Calendar },
  { key: 'progress', label: 'Progress', href: '/progress', Icon: TrendingUp },
  { key: 'activity', label: 'Activity', href: '/activity', Icon: Activity },
  { key: 'settings', label: 'Settings', href: '/settings', Icon: SlidersHorizontal },
];

const NeedsReconnectContext = createContext(false);

/**
 * Tells the tab bar that the Google connection is expired: Activity gets a dot (and a spoken
 * "needs reconnecting"). The (tabs) layout reads the connection on the server and passes a boolean.
 */
export function ActivityDotProvider({
  expired,
  children,
}: {
  expired: boolean;
  children: ReactNode;
}) {
  return (
    <NeedsReconnectContext.Provider value={expired}>{children}</NeedsReconnectContext.Provider>
  );
}

/** The tab a path belongs to: `/progress/bench` is Progress. Null outside the four tabs. */
export function tabFromPath(pathname: string | null): TabKey | null {
  if (!pathname) return null;
  const tab = TABS.find((t) => pathname === t.href || pathname.startsWith(`${t.href}/`));
  return tab?.key ?? null;
}

/**
 * The four tabs. `island`: icon over label in equal columns (phone). `panel`: icon beside label,
 * one per row (desktop). The active tab sits on a pill that slides to the next tab (Motion
 * `layoutId`, base 200 ms ease-out; it snaps under reduced motion). Render it inside a
 * `<nav aria-label="Main">`; it stays mounted across tabs (the (tabs) layout), so the pill moves.
 *
 * The pill moves on tap, not when the route commits: a slow page would otherwise hold it still
 * for a second. `aria-current` stays on the page actually shown. The tapped tab is shown only
 * while `active` is still the tab it was tapped from, so it never outlives the navigation.
 */
export function TabNav({ active, layout }: { active: TabKey | null; layout: 'island' | 'panel' }) {
  const island = layout === 'island';
  const needsReconnect = useContext(NeedsReconnectContext);
  const transition = usePillTransition();
  const [tapped, setTapped] = useState<{ from: TabKey | null; to: TabKey } | null>(null);
  const shown = tapped && tapped.from === active ? tapped.to : active;
  const onTap = (key: TabKey) => (e: MouseEvent<HTMLAnchorElement>) => {
    // A new-tab or new-window click leaves this page where it is.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    setTapped(key === active ? null : { from: active, to: key });
  };
  return (
    <>
      {TABS.map(({ key, label, href, Icon }) => {
        const on = key === shown;
        const dot = key === 'activity' && needsReconnect;
        return (
          <Link
            key={key}
            href={href}
            // The whole page, fetched once the island shows and kept for staleTimes.static
            // (next.config.ts): a tab opens at once, with no skeleton and no server trip.
            prefetch={true}
            onClick={onTap(key)}
            aria-current={key === active ? 'page' : undefined}
            aria-label={dot ? `${label}, needs reconnecting` : undefined}
            data-tab={key}
            className={cn(
              'relative rounded-full font-semibold text-muted no-underline select-none',
              'transition-colors duration-base ease-out',
              FOCUS,
              island
                ? 'grid h-tap-big min-w-0 content-center justify-items-center gap-1 text-tab'
                : 'flex h-tap items-center gap-3 px-3 text-base',
              on && 'text-ink',
            )}
          >
            {on ? (
              <motion.span
                layoutId={`tab-pill-${layout}`}
                transition={transition}
                aria-hidden="true"
                data-pill=""
                className={cn(
                  'absolute inset-0 rounded-full',
                  island ? 'bg-background light:bg-well' : 'bg-well light:bg-surface',
                )}
              />
            ) : null}
            <Icon
              size={island ? ICON_SIZE.island : ICON_SIZE.md}
              className={cn(
                'relative transition-colors duration-base ease-out',
                on && 'text-accent-ink',
              )}
            />
            <span className={cn('relative', island && 'max-w-full truncate leading-none')}>
              {label}
            </span>
            {dot ? (
              <i
                aria-hidden="true"
                data-dot=""
                className={cn(
                  'size-[10px] rounded-full bg-warning',
                  island
                    ? 'absolute top-[7px] left-[calc(50%+7px)] shadow-[0_0_0_2px_var(--well)]'
                    : 'relative ml-auto',
                )}
              />
            ) : null}
          </Link>
        );
      })}
    </>
  );
}
