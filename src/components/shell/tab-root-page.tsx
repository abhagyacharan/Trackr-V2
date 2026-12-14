import * as React from 'react';
import { ShellPanel } from './shell-panel';

const TITLE = 'font-display font-black uppercase leading-[.86] tracking-[.005em] text-ink';

/**
 * A tab root (Progress, Activity, Settings): the big uppercase title, then the page. The shell
 * itself comes from the (tabs) layout; on desktop the title goes into the panel.
 */
export function TabRootPage({
  title,
  panel,
  children,
}: {
  title: string;
  /** Extra desktop panel content under the title. */
  panel?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <>
      <ShellPanel>
        <h1 className={`${TITLE} text-2xl`}>{title}</h1>
        {panel}
      </ShellPanel>
      {/* phone: the title heads the page; on desktop it lives in the panel (this one is hidden) */}
      <h1 className={`${TITLE} px-1 text-2xl lg:hidden`}>{title}</h1>
      {children}
    </>
  );
}
