'use client';

import * as React from 'react';
import { RefreshCw } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { StatusPage } from './status-page';

/**
 * 9a, server error. Try again re-runs what failed (the boundary's `retry`); Go to Today is a
 * plain <a>, a full load, so it still works when the client router is what broke.
 */
export function ServerErrorBody({ onRetry }: { onRetry: () => void }) {
  return (
    <StatusPage
      code="500"
      title="Something broke"
      lede="That's on our side, not yours. Anything you logged on this phone is safe and will sync."
    >
      <Button pill className="w-full" onClick={onRetry}>
        <RefreshCw aria-hidden="true" />
        Try again
      </Button>
      <Button asChild variant="ghost" className="w-full">
        <a href="/today">Go to Today</a>
      </Button>
    </StatusPage>
  );
}
