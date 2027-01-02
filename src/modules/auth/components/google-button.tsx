'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { GoogleMark } from '@/components/ui/google-mark';
import { signIn } from '@/lib/auth-client';
import { safeNext } from '@/lib/safe-next';
import { attempt, type AuthFailure } from '../attempt';

/**
 * "Continue with Google": the browser leaves for Google and comes back to `next`. Cancelled
 * or refused sign-ins come back to `/?error=…` (0a). Only rendered when Google is configured.
 */
export function GoogleButton({
  next,
  primary = false,
  disabled,
  onFail,
}: {
  next?: string | null;
  primary?: boolean;
  disabled?: boolean;
  onFail?: (failure: AuthFailure) => void;
}) {
  const [busy, setBusy] = React.useState(false);
  return (
    <Button
      pill
      variant={primary ? 'primary' : 'secondary'}
      className="w-full cursor-pointer"
      disabled={disabled}
      loading={busy}
      onClick={async () => {
        setBusy(true);
        const failure = await attempt((fetchOptions) =>
          signIn.social({
            provider: 'google',
            callbackURL: safeNext(next),
            errorCallbackURL: '/',
            fetchOptions,
          }),
        );
        // On success the browser is already leaving for Google; keep the busy state.
        if (failure) {
          setBusy(false);
          onFail?.(failure);
        }
      }}
    >
      <GoogleMark />
      Continue with Google
    </Button>
  );
}
