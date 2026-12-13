'use client';

import * as React from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { sendVerificationEmail } from '@/lib/auth-client';
import { authErrorCopy } from '@/lib/auth-errors';
import { useOnline } from '@/lib/use-online';
import { attempt, type AuthFailure } from '../attempt';
import { Alt, Announce, AuthFoot, FormNote } from './chrome';

/** 0g "Expired or used": a fresh link to the signed-in address, or sign in first. */
export function VerifyResend({ email }: { email: string | null }) {
  const online = useOnline();
  const [busy, setBusy] = React.useState(false);
  const [sent, setSent] = React.useState(false);
  const [failure, setFailure] = React.useState<AuthFailure | null>(null);

  async function resend() {
    if (!email || busy || !online) return;
    setBusy(true);
    setFailure(null);
    const result = await attempt((fetchOptions) =>
      sendVerificationEmail({ email, callbackURL: '/verify', fetchOptions }),
    );
    setBusy(false);
    if (result) setFailure(result);
    else setSent(true);
  }

  return (
    <AuthFoot>
      <Announce>
        {!online ? (
          <FormNote tone="warn" title={authErrorCopy.NETWORK.message}>
            {authErrorCopy.NETWORK.detail}
          </FormNote>
        ) : failure ? (
          <FormNote tone="warn" title={failure.message}>
            {failure.code === 'RATE_LIMITED'
              ? 'Wait a few minutes, then try again. The last link still works until it expires.'
              : failure.detail}
          </FormNote>
        ) : sent ? (
          <FormNote tone="good" title="Sent. Check your email">
            Check spam if it isn&apos;t there in a minute.
          </FormNote>
        ) : null}
      </Announce>
      {email ? (
        <Button pill className="w-full" loading={busy} disabled={!online || sent} onClick={resend}>
          Send a new link
        </Button>
      ) : (
        <Button asChild pill className="w-full">
          <Link href="/signin?next=/verify">Send a new link</Link>
        </Button>
      )}
      <Alt>
        <Link href="/today">Go to Today</Link>
      </Alt>
    </AuthFoot>
  );
}
