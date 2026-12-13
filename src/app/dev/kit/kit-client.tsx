'use client';

import * as React from 'react';
import { Banner } from '@/components/ui/banner';
import { ErrorCard } from '@/components/ui/error-card';
import { Button } from '@/components/ui/button';
import { Mail } from '@/components/icons';

/** The parts of the kit that take callbacks, so they must be client components. */
export function KitInteractive() {
  const [retries, setRetries] = React.useState(0);
  const [loading, setLoading] = React.useState(false);
  return (
    <>
      <Banner tone="info" icon={<Mail />} action={{ label: 'Resend', onClick: () => undefined }}>
        <p>Confirm your email</p>
        <p>We sent a link to you@example.com.</p>
      </Banner>
      <ErrorCard title="Couldn't load Today" onRetry={() => setRetries((n) => n + 1)} />
      <p className="text-sm text-muted" aria-live="polite">
        Retries: {retries}
      </p>
      <Button
        loading={loading}
        onClick={() => {
          setLoading(true);
          setTimeout(() => setLoading(false), 1500);
        }}
      >
        Click to load
      </Button>
    </>
  );
}
