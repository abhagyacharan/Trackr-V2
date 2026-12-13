'use client';

import * as React from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { signUp } from '@/lib/auth-client';
import { authErrorCopy, rateLimitedDetail } from '@/lib/auth-errors';
import { safeNext } from '@/lib/safe-next';
import { useOnline } from '@/lib/use-online';
import { attempt, type AuthFailure } from '../attempt';
import { signUpSchema } from '../schemas';
import { Alt, Announce, AuthFoot, FormBody, FormNote } from './chrome';
import { EmailField, NewPasswordField } from './fields';
import { GoogleButton } from './google-button';

/** 0b: create an account with email and password (or Google). */
export function SignUpForm({ google, next }: { google: boolean; next?: string }) {
  const online = useOnline();
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [touched, setTouched] = React.useState({ email: false, password: false });
  const [busy, setBusy] = React.useState(false);
  const [failure, setFailure] = React.useState<AuthFailure | null>(null);

  const q = next ? `?next=${encodeURIComponent(next)}` : '';
  const emailServer = failure?.code === 'INVALID_EMAIL' ? failure.message : null;
  const passwordServer =
    failure?.code === 'WEAK_PASSWORD' || failure?.code === 'BREACHED_PASSWORD'
      ? failure.message
      : null;
  const taken = failure?.code === 'EMAIL_TAKEN';
  const note =
    !online || (failure && !emailServer && !passwordServer && !taken)
      ? !online
        ? { ...authErrorCopy.NETWORK, tone: 'warn' as const }
        : { ...failure!, tone: 'warn' as const }
      : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !online) return;
    setTouched({ email: true, password: true });
    const parsed = signUpSchema.safeParse({ email, password });
    if (!parsed.success) return;
    setBusy(true);
    setFailure(null);
    const { email: address } = parsed.data;
    const result = await attempt((fetchOptions) =>
      signUp.email({
        email: address,
        password,
        name: address.split('@')[0] || address,
        fetchOptions,
      }),
    );
    if (result) {
      setFailure(result);
      setBusy(false);
      return;
    }
    // A full load, so the new session cookie is read from the first request.
    window.location.assign(safeNext(next));
  }

  const clear = () => failure && setFailure(null);

  return (
    <form onSubmit={submit} noValidate className="flex flex-1 flex-col">
      <FormBody>
        <Announce>
          {taken ? (
            <>
              <FormNote title={authErrorCopy.EMAIL_TAKEN.message}>
                {authErrorCopy.EMAIL_TAKEN.detail}
              </FormNote>
              <div className="-mt-2 flex gap-2">
                <Button asChild variant="secondary" size="sm">
                  <Link href={`/signin${q}`}>Sign in</Link>
                </Button>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/forgot">Reset password</Link>
                </Button>
              </div>
            </>
          ) : null}
        </Announce>
        <EmailField
          id="email"
          value={email}
          onChange={(v) => {
            setEmail(v);
            clear();
          }}
          touched={touched.email}
          onBlur={() => email && setTouched((t) => ({ ...t, email: true }))}
          serverError={emailServer}
          disabled={busy}
        />
        <NewPasswordField
          id="password"
          value={password}
          onChange={(v) => {
            setPassword(v);
            clear();
          }}
          touched={touched.password}
          onBlur={() => password && setTouched((t) => ({ ...t, password: true }))}
          serverError={passwordServer}
          disabled={busy}
        />
      </FormBody>
      <AuthFoot>
        <Announce>
          {note ? (
            <FormNote tone={note.tone} title={note.message}>
              {failure?.code === 'RATE_LIMITED' && failure.retryAfter
                ? rateLimitedDetail(failure.retryAfter)
                : note.detail}
            </FormNote>
          ) : null}
        </Announce>
        <Button
          type="submit"
          pill
          className="w-full"
          loading={busy}
          disabled={!online || (!busy && (email === '' || password === ''))}
        >
          {busy ? 'Creating account' : 'Create account'}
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
          Have an account? <Link href={`/signin${q}`}>Sign in</Link>
        </Alt>
      </AuthFoot>
    </form>
  );
}
