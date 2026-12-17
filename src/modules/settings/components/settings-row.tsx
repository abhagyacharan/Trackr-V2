'use client';

import * as React from 'react';
import Link from 'next/link';
import { ChevronRight } from '@/components/icons';
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { cn } from '@/lib/cn';

type Common = {
  icon: React.ReactNode;
  title: string;
  /** The muted line under the title (a hint, or "Needs a connection"). */
  sub?: React.ReactNode;
  /** The value at the right (a count, a time zone). */
  value?: React.ReactNode;
  /** Red title and icon: Delete account, the one red row of 4a. */
  danger?: boolean;
  chevron?: boolean;
};

/**
 * One row of the 4a list: a link (`href`), a button (`onClick`) or plain content (`children`
 * at the right, like the units control). Disabled rows keep their place and say why in `sub`.
 */
export function SettingsRow(
  props: Common &
    (
      | { href: string; onClick?: undefined; disabled?: undefined; children?: undefined }
      | {
          href?: undefined;
          onClick: () => void;
          disabled?: boolean;
          children?: undefined;
        }
      | { href?: undefined; onClick?: undefined; disabled?: undefined; children?: React.ReactNode }
    ),
) {
  const { icon, title, sub, value, danger, href, onClick, disabled, children } = props;
  const chevron = props.chevron ?? Boolean(href || onClick);
  const inner = (
    <>
      <ItemMedia variant="icon" className={cn(danger && 'text-bad')}>
        {icon}
      </ItemMedia>
      <ItemContent>
        <ItemTitle className={cn(danger && 'text-bad')}>{title}</ItemTitle>
        {sub ? <ItemDescription>{sub}</ItemDescription> : null}
      </ItemContent>
      {value ? (
        <span className="max-w-[45%] text-right text-sm font-semibold [overflow-wrap:anywhere] text-muted">
          {value}
        </span>
      ) : null}
      {children}
      {chevron ? <ChevronRight aria-hidden="true" className="shrink-0 text-muted" /> : null}
    </>
  );
  if (href) {
    return (
      <div role="listitem">
        <Item asChild>
          <Link href={href}>{inner}</Link>
        </Item>
      </div>
    );
  }
  if (onClick) {
    return (
      <div role="listitem">
        <Item asChild>
          <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            className="disabled:cursor-not-allowed disabled:opacity-50"
          >
            {inner}
          </button>
        </Item>
      </div>
    );
  }
  return (
    <div role="listitem">
      <Item>{inner}</Item>
    </div>
  );
}
