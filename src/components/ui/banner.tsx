'use client';

import * as React from 'react';
import Link from 'next/link';
import { CircleAlert, TriangleAlert } from '@/components/icons';
import { cn } from '@/lib/cn';
import { Button } from './button';

export type BannerProps = {
  tone: 'warning' | 'info';
  /** Usually `<p>Title</p><p>Detail</p>`: the first line is bold, the second muted. */
  children: React.ReactNode;
  action?: { label: string; onClick?: () => void; href?: string };
  /** Replaces the tone's icon (the prototypes use a mail or phone icon for info). */
  icon?: React.ReactNode;
  className?: string;
};

export function Banner({ tone, children, action, icon, className }: BannerProps) {
  const Icon = tone === 'warning' ? TriangleAlert : CircleAlert;
  return (
    <div
      role="status"
      className={cn('flex items-center gap-3 rounded-md bg-well py-3 pr-2 pl-4 text-sm', className)}
    >
      <span className={cn('shrink-0', tone === 'warning' && 'text-warning')}>
        {icon ?? <Icon />}
      </span>
      <div className="min-w-0 flex-1 leading-[var(--leading-sm)] font-bold [&_p+p]:font-medium [&_p+p]:text-muted">
        {children}
      </div>
      {action ? (
        action.href ? (
          <Button asChild variant="ghost" size="sm" className="px-3">
            <Link href={action.href}>{action.label}</Link>
          </Button>
        ) : (
          <Button variant="ghost" size="sm" className="px-3" onClick={action.onClick}>
            {action.label}
          </Button>
        )
      ) : null}
    </div>
  );
}
