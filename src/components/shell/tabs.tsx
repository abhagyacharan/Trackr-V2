import Link from 'next/link';
import { Activity, Calendar, SlidersHorizontal, TrendingUp, ICON_SIZE } from '@/components/icons';
import { cn } from '@/lib/cn';
import { FOCUS } from '@/components/ui/styles';

export type TabKey = 'today' | 'progress' | 'activity' | 'settings';

export const TABS: { key: TabKey; label: string; href: string; Icon: typeof Calendar }[] = [
  { key: 'today', label: 'Today', href: '/today', Icon: Calendar },
  { key: 'progress', label: 'Progress', href: '/progress', Icon: TrendingUp },
  { key: 'activity', label: 'Activity', href: '/activity', Icon: Activity },
  { key: 'settings', label: 'Settings', href: '/settings', Icon: SlidersHorizontal },
];

/** The four tabs: icon over label in the phone island, icon beside label in the desktop panel. */
export function Tabs({ active, layout }: { active: TabKey; layout: 'island' | 'panel' }) {
  const island = layout === 'island';
  return (
    <>
      {TABS.map(({ key, label, href, Icon }) => {
        const on = key === active;
        return (
          <Link
            key={key}
            href={href}
            aria-current={on ? 'page' : undefined}
            className={cn(
              'relative rounded-full font-semibold text-muted no-underline',
              FOCUS,
              island
                ? 'grid h-tap-big content-center justify-items-center gap-px text-tab'
                : 'flex h-tap items-center gap-3 px-3 text-base',
              on && 'text-ink',
              on && island && 'bg-background [[data-theme=light]_&]:bg-well',
              on && !island && 'bg-well [[data-theme=light]_&]:bg-surface',
            )}
          >
            <Icon
              size={island ? ICON_SIZE.island : ICON_SIZE.md}
              className={cn(on && 'text-accent-ink')}
            />
            <span>{label}</span>
          </Link>
        );
      })}
    </>
  );
}
