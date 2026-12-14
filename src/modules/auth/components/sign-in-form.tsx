'use client';

import * as React from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { PasswordField } from '@/components/ui/password-field';
import { signIn } from '@/lib/auth-client';
import { authErrorCopy, rateLimitedDetail } from '@/lib/auth-errors';
import { safeNext } from '@/lib/safe-next';
import { useOnline } from '@/lib/use-online';
import { attempt, type AuthFailure } from '../attempt';
import { signInSchema } from '../schemas';
import { useCountdown } from '../use-countdown';
import { Alt, Announce, AuthFoot, FormBody, FormNote } from './chrome';
import { GoogleButton } from './google-button';

/** 0d: sign in with email and password (or Google). */
export function SignInForm({ google, next }: { google: boolean; next?: string }) {
  const online = useOnline();
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [failure, setFailure] = React.useState<AuthFailure | null>(null);
  const wait = useCountdown();

  const q = next ? `?next=${encodeURIComponent(next)}` : '';
  const slowed = wait.left > 0;
  const note = !online
    ? { ...authErrorCopy.NETWORK, tone: 'warn' as const }
    : failure
      ? {
          ...failure,
          tone:
            failure.code === 'RATE_LIMITED' || failure.code === 'NETWORK'
              ? ('warn' as const)
              : ('bad' as const),
        }
      : null;
  const noteDetail =
    failure?.code === 'RATE_LIMITED' && failure.retryAfter
      ? rateLimitedDetail(slowed ? wait.left : failure.retryAfter)
      : note?.detail;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !online || slowed) return;
    const parsed = signInSchema.safeParse({ email, password });
    if (!parsed.success) return;
    setBusy(true);
    setFailure(null);
    const result = await attempt((fetchOptions) =>
      signIn.email({ email: parsed.data.email, password, fetchOptions }),
    );
    if (result) {
      setFailure(result);
      setBusy(false);
      if (result.code === 'RATE_LIMITED' && result.retryAfter) wait.start(result.retryAfter);
      return;
    }
    window.location.assign(safeNext(next));
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-1 flex-col">
      <FormBody>
        <TextField
          label="Email"
          id="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={busy}
        />
        <PasswordField
          label="Password"
          id="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={busy}
        />
        <Link
          href="/forgot"
          className="-mt-3 -ml-2 inline-flex min-h-tap items-center justify-self-start px-2 font-bold text-accent-ink focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          Forgot password?
        </Link>
      </FormBody>
      <AuthFoot>
        <Announce>
          {note ? (
            <FormNote tone={note.tone} title={note.message}>
              {noteDetail}
            </FormNote>
          ) : null}
        </Announce>
        <Button
          type="submit"
          pill
          className="w-full"
          loading={busy}
          disabled={!online || slowed || (!busy && (email === '' || password === ''))}
        >
          {busy ? 'Signing in' : slowed ? `Try again in ${wait.left} s` : 'Sign in'}
        </Button>
        {google ? (
          <>
            <div className="flex items-center gap-3 text-sm font-semibold text-muted before:h-[2px] before:flex-1 before:bg-hairline after:h-[2px] after:flex-1 after:bg-hairline">
              or
            </div>
            <GoogleButton next={next} disabled={!online || busy} onFail={(f) => setFailure(f)} />
          </>
        ) : null}
        <Alt>
          New to Trackr? <Link href={`/signup${q}`}>Create an account</Link>
        </Alt>
      </AuthFoot>
    </form>
  );
}
