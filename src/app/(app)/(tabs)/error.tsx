'use client';

import { usePathname } from 'next/navigation';
import { TabRootPage } from '@/components/shell/tab-root-page';
import { TABS, tabFromPath } from '@/components/shell/tabs';
import { ErrorCard } from '@/components/ui/error-card';

/** The error screen of every tab page, inside the shell: the tab's title, then the card with Try again. */
export default function TabError({ reset }: { error: Error; reset: () => void }) {
  const key = tabFromPath(usePathname()) ?? 'today';
  const title = TABS.find((t) => t.key === key)!.label;
  return (
    <TabRootPage title={title}>
      <ErrorCard
        className="mt-4 lg:mt-[88px] lg:max-w-[680px]"
        title={`Couldn't load ${title}`}
        onRetry={reset}
      />
    </TabRootPage>
  );
}
