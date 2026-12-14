'use client';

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
 */
export function TabNav({ active, layout }: { active: TabKey | null; layout: 'island' | 'panel' }) {
  const island = layout === 'island';
  const transition = usePillTransition();
  return (
    <>
      {TABS.map(({ key, label, href, Icon }) => {
        const on = key === active;
        return (
          <Link
            key={key}
            href={href}
            aria-current={on ? 'page' : undefined}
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
          </Link>
        );
      })}
    </>
  );
}
