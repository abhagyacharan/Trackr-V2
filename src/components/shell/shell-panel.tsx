import * as React from 'react';
import { cn } from '@/lib/cn';

/**
 * A page's content for the desktop panel (the title, the date, the streak, habits): it sits in
 * the 400 px panel between the wordmark and the tabs, from 1024 px up. Hidden on the phone, where
 * the page shows its own header instead. Render it anywhere in a tab page, once.
 * Cards inside (`data-card`) step one tone the other way so they stay visible on the panel.
 */
export function ShellPanel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      data-shell-panel=""
      className={cn(
        'fixed top-[var(--panel-top)] bottom-[var(--panel-bottom)] left-0 z-[calc(var(--z-sticky)+1)] hidden min-h-0 w-[400px] flex-col overflow-x-hidden overflow-y-auto px-8 lg:flex [&>*]:shrink-0',
        '[&_[data-card]]:bg-well light:[&_[data-card]]:bg-surface',
        className,
      )}
    >
      {children}
    </div>
  );
}
