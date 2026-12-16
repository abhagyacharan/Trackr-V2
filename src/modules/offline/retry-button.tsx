'use client';

import { RefreshCw } from '@/components/icons';
import { Button } from '@/components/ui/button';

/** 9a offline: load the page the user asked for again (the address bar still shows it). */
export function RetryButton() {
  return (
    <Button variant="ghost" className="w-full" onClick={() => window.location.reload()}>
      <RefreshCw aria-hidden="true" />
      Try again
    </Button>
  );
}
