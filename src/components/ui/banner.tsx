'use client';

import * as React from 'react';
import Link from 'next/link';
import { CircleAlert, TriangleAlert } from '@/components/icons';
import { cn } from '@/lib/cn';
import { Alert, AlertAction, AlertContent } from './alert';
import { Button } from './button';

export type BannerProps = {
  tone: 'warning' | 'info' | 'act';
  /** Usually `<p>Title</p><p>Detail</p>`: the first line is bold, the second muted. */
  children: React.ReactNode;
  action?: { label: string; onClick?: () => void; href?: string };
  /** Replaces the tone's icon (the prototypes use a mail or phone icon for info). */
  icon?: React.ReactNode;
  className?: string;
};

/** A banner over a screen's content (1a "Confirm your email", "Reconnect Fitbit"): shadcn `alert`. */
export function Banner({ tone, children, action, icon, className }: BannerProps) {
  const Icon = tone === 'warning' ? TriangleAlert : CircleAlert;
  return (
    <Alert
      role="status"
      tone={tone}
      className={cn('items-center py-3 pr-2', className)}
      data-tone={tone}
    >
      {icon ?? <Icon />}
      <AlertContent className="font-bold [&_p+p]:font-medium [&_p+p]:text-muted">
        {children}
      </AlertContent>
      {action ? (
        <AlertAction>
          {action.href ? (
            <Button asChild variant="ghost" size="sm" className="px-3">
              <Link href={action.href}>{action.label}</Link>
            </Button>
          ) : (
            <Button variant="ghost" size="sm" className="px-3" onClick={action.onClick}>
              {action.label}
            </Button>
          )}
        </AlertAction>
      ) : null}
    </Alert>
  );
}
