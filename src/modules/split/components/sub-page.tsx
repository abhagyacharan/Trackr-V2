import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft } from '@/components/icons';
import { ShellPanel } from '@/components/shell/shell-panel';
import { Button } from '@/components/ui/button';
import { FOCUS } from '@/components/ui/styles';
import { cn } from '@/lib/cn';

const TITLE = 'font-display font-black uppercase leading-[.86] tracking-[.005em] text-ink';

/**
 * A page under a tab (4b Split, 4c Split day): on the phone a header with the back arrow, the
 * title and the page's actions; on desktop the title and a "Settings" back button go in the panel
 * and the actions sit above the content. `foot` is the main action: on the phone it floats above
 * the tab island, on desktop it follows the content. The shell comes from the (tabs) layout.
 */
export function SubPage({
  title,
  backHref = '/settings',
  backLabel = 'Settings',
  lede,
  actions,
  foot,
  children,
}: {
  title: string;
  backHref?: string;
  backLabel?: string;
  /** A line under the title: in the desktop panel, and under the header on the phone (4d). */
  lede?: React.ReactNode;
  actions?: React.ReactNode;
  foot?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <>
      <ShellPanel>
        <Button asChild variant="ghost" className="-mt-2 -ml-3 self-start">
          <Link href={backHref}>
            <ArrowLeft aria-hidden="true" />
            {backLabel}
          </Link>
        </Button>
        <h1 className={cn(TITLE, 'mt-3 text-2xl [overflow-wrap:anywhere]')}>{title}</h1>
        {lede ? <p className="mt-3 text-sm text-muted">{lede}</p> : null}
      </ShellPanel>

      <div className="flex min-h-[calc(100dvh-var(--space-4)-var(--dock)*2-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col lg:block lg:min-h-0 lg:max-w-[680px]">
        <header className="-mx-2 flex min-h-[56px] items-center gap-1 lg:hidden">
          <Link
            href={backHref}
            aria-label={backLabel}
            className={cn(
              'grid size-tap shrink-0 place-items-center rounded-full text-ink transition-transform duration-fast ease-out active:scale-[.98]',
              FOCUS,
            )}
          >
            <ArrowLeft aria-hidden="true" />
          </Link>
          <h1
            className={cn(
              'min-w-0 flex-1 truncate font-display text-xl leading-[1.0625] font-extrabold text-ink uppercase',
            )}
          >
            {title}
          </h1>
          {actions}
        </header>
        {actions ? (
          <div className="mb-3 hidden items-center justify-end gap-2 lg:flex">{actions}</div>
        ) : null}

        {lede ? <p className="mx-1 mt-1 mb-[14px] text-sm text-muted lg:hidden">{lede}</p> : null}
        <div className="mt-2 lg:mt-0">{children}</div>

        {foot ? (
          <div className="sticky bottom-[calc(var(--dock)+var(--space-6)+var(--space-3)+env(safe-area-inset-bottom))] z-[var(--z-sticky)] mt-auto grid gap-2 pt-6 lg:static lg:mt-0 lg:pt-4">
            {foot}
          </div>
        ) : null}
      </div>
    </>
  );
}
