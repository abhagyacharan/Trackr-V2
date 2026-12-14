'use client';

import { RefreshCw } from '@/components/icons';
import { cn } from '@/lib/cn';
import { Button } from './button';

export type ErrorCardProps = {
  title?: string;
  message?: string;
  onRetry?: () => void;
  className?: string;
};

export function ErrorCard({
  title = "Couldn't load this",
  message = 'Check your connection, then try again. Anything you logged on this phone is safe.',
  onRetry,
  className,
}: ErrorCardProps) {
  return (
    <div
      role="alert"
      className={cn('grid justify-items-start gap-1 rounded-md bg-surface px-4 py-5', className)}
    >
      <p className="text-base font-extrabold">{title}</p>
      <p className="text-sm text-muted">{message}</p>
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry} className="mt-3">
          <RefreshCw />
          Try again
        </Button>
      ) : null}
    </div>
  );
}
