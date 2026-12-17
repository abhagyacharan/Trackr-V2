'use client';

import * as React from 'react';
import Link from 'next/link';
import { Mail } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { FOCUS } from '@/components/ui/styles';
import { authErrorCopy } from '@/lib/auth-errors';
import { useOnline } from '@/lib/use-online';
import { Alt, Announce, AuthFoot, FormNote } from './chrome';
import { GoogleButton } from './google-button';

/** 0a's buttons. `error` comes from the `?error=` of a failed Google sign-in. */
export function WelcomeActions({
  google,
  next,
  error,
}: {
  google: boolean;
  next?: string;
  error?: { title: string; detail?: string } | null;
}) {
  const online = useOnline();
  const [failure, setFailure] = React.useState<{ title: string; detail?: string } | null>(null);
  const shown = !online
    ? { title: authErrorCopy.NETWORK.message, detail: authErrorCopy.NETWORK.detail, warn: true }
    : failure
      ? { ...failure, warn: false }
      : error
        ? { ...error, warn: false }
        : null;
  const q = next ? `?next=${encodeURIComponent(next)}` : '';
  return (
    <AuthFoot>
      <Announce>
        {shown ? (
          <FormNote tone={shown.warn ? 'warn' : 'bad'} title={shown.title}>
            {shown.detail}
          </FormNote>
        ) : null}
      </Announce>
      {google ? (
        <GoogleButton
          primary
          next={next}
          disabled={!online}
          onFail={(f) => setFailure({ title: f.message, detail: f.detail })}
        />
      ) : null}
      <Button
        asChild
        pill
        variant={google ? 'secondary' : 'primary'}
        className="w-full"
        disabled={!online}
      >
        <Link
          href={`/signup${q}`}
          onClick={(e) => {
            if (!online) e.preventDefault();
          }}
        >
          <Mail />
          Sign up with email
        </Link>
      </Button>
      <Alt>
        Have an account? <Link href={`/signin${q}`}>Sign in</Link>
      </Alt>
      <p className="text-center text-xs text-muted [&_a]:rounded-sm [&_a]:font-semibold [&_a]:text-ink [&_a]:underline">
        By continuing you agree to the{' '}
        <Link href="/terms" className={FOCUS}>
          Terms
        </Link>{' '}
        and{' '}
        <Link href="/privacy" className={FOCUS}>
          Privacy policy
        </Link>
        .
      </p>
    </AuthFoot>
  );
}
