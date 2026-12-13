import * as React from 'react';
import { AppShell } from './app-shell';
import type { TabKey } from './tabs';

const TITLE = 'font-display font-black uppercase leading-[.86] tracking-[.005em] text-ink';

/** A tab root (Progress, Activity, Settings): the big uppercase title, then the page. */
export function TabRootPage({
  title,
  active,
  panel,
  children,
}: {
  title: string;
  active: TabKey;
  /** Extra desktop panel content under the title. */
  panel?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <AppShell
      active={active}
      panel={
        <>
          <h1 className={`${TITLE} text-2xl`}>{title}</h1>
          {panel}
        </>
      }
    >
      {/* phone: the title heads the page; on desktop it lives in the panel (this one is hidden) */}
      <h1 className={`${TITLE} px-1 text-2xl lg:hidden`}>{title}</h1>
      {children}
    </AppShell>
  );
}
