'use client';

import { RefreshCw } from '@/components/icons';
import { Alert, AlertDescription, AlertTitle } from './alert';
import { Button } from './button';

export type ErrorCardProps = {
  title?: string;
  message?: string;
  onRetry?: () => void;
  className?: string;
};

/** "Couldn't load …" with Try again: shadcn `alert` as a card on the surface. */
export function ErrorCard({
  title = "Couldn't load this",
  message = 'Check your connection, then try again. Anything you logged on this phone is safe.',
  onRetry,
  className,
}: ErrorCardProps) {
  return (
    <Alert variant="card" className={className}>
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="mt-0">{message}</AlertDescription>
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry} className="mt-3">
          <RefreshCw />
          Try again
        </Button>
      ) : null}
    </Alert>
  );
}
