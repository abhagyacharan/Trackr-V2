'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { resetPassword } from '@/lib/auth-client';
import { authErrorCopy } from '@/lib/auth-errors';
import { safeNext } from '@/lib/safe-next';
import { useOnline } from '@/lib/use-online';
import { attempt, type AuthFailure } from '../attempt';
import { resetSchema } from '../schemas';
import { Announce, AuthFoot, AuthHeading, AuthTop, FormBody, FormNote, Lede } from './chrome';
import { NewPasswordField } from './fields';
import { ResetLinkExpired } from './link-expired';

/** 0f: choose a new password from the reset email's link. Saving signs in and lands on Today. */
export function ResetForm({ token }: { token: string }) {
  const online = useOnline();
  const [password, setPassword] = React.useState('');
  const [touched, setTouched] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [failure, setFailure] = React.useState<AuthFailure | null>(null);

  if (failure?.code === 'TOKEN_EXPIRED') return <ResetLinkExpired />;

  const fieldError =
    failure?.code === 'WEAK_PASSWORD' || failure?.code === 'BREACHED_PASSWORD'
      ? failure.message
      : null;
  const note = !online ? authErrorCopy.NETWORK : failure && !fieldError ? failure : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !online) return;
    setTouched(true);
    if (!resetSchema.safeParse({ password }).success) return;
    setBusy(true);
    setFailure(null);
    const result = await attempt((fetchOptions) =>
      resetPassword({ newPassword: password, token, fetchOptions }),
    );
    if (result) {
      setFailure(result);
      setBusy(false);
      return;
    }
    // Saving signed this browser in (other sessions are revoked): on to Today.
    window.location.assign(safeNext(null));
  }

  return (
    <>
      <AuthTop />
      <AuthHeading>Choose a new password</AuthHeading>
      <Lede>Saving signs you out on your other devices.</Lede>
      <form onSubmit={submit} noValidate className="flex flex-1 flex-col">
        <FormBody>
          <NewPasswordField
            id="password"
            label="New password"
            value={password}
            onChange={(v) => {
              setPassword(v);
              if (failure) setFailure(null);
            }}
            touched={touched}
            onBlur={() => password && setTouched(true)}
            serverError={fieldError}
            disabled={busy}
          />
        </FormBody>
        <AuthFoot>
          <Announce>
            {note ? (
              <FormNote tone={online ? 'bad' : 'warn'} title={note.message}>
                {note.detail}
              </FormNote>
            ) : null}
          </Announce>
          <Button
            type="submit"
            pill
            className="w-full"
            loading={busy}
            disabled={!online || (!busy && password === '')}
          >
            {busy ? 'Saving' : 'Save and sign in'}
          </Button>
        </AuthFoot>
      </form>
    </>
  );
}
