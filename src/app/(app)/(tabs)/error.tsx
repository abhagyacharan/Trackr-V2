'use client';

import { usePathname } from 'next/navigation';
import { TabRootPage } from '@/components/shell/tab-root-page';
import type { TabKey } from '@/components/shell/tabs';
import { ErrorCard } from '@/components/ui/error-card';

const TABS: { key: TabKey; title: string }[] = [
  { key: 'progress', title: 'Progress' },
  { key: 'activity', title: 'Activity' },
  { key: 'settings', title: 'Settings' },
  { key: 'today', title: 'Today' },
];

/** The error screen of every signed-in page: the tab's title, then the card with Try again. */
export default function AppError({ reset }: { error: Error; reset: () => void }) {
  const pathname = usePathname();
  const tab = TABS.find((t) => pathname.startsWith(`/${t.key}`)) ?? TABS[3];
  return (
    <TabRootPage title={tab.title} active={tab.key}>
      <ErrorCard
        className="mt-4 lg:mt-[88px] lg:max-w-[680px]"
        title={`Couldn't load ${tab.title}`}
        onRetry={reset}
      />
    </TabRootPage>
  );
}
