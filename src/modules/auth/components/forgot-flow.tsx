'use client';

import * as React from 'react';
import Link from 'next/link';
import { Mail } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { requestPasswordReset } from '@/lib/auth-client';
import { authErrorCopy } from '@/lib/auth-errors';
import { useOnline } from '@/lib/use-online';
import { attempt, type AuthFailure } from '../attempt';
import { forgotSchema } from '../schemas';
import { useCountdown } from '../use-countdown';
import {
  Alt,
  Announce,
  AuthFoot,
  AuthHeading,
  AuthTop,
  BigIcon,
  FormBody,
  FormNote,
  Lede,
  MailAddr,
} from './chrome';
import { EmailField } from './fields';

const RESEND_SECONDS = 60;

/** 0e (ask for a link) and, once it is sent, 0c (check your email). Same route, same page. */
export function ForgotFlow() {
  const online = useOnline();
  const [email, setEmail] = React.useState('');
  const [touched, setTouched] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [failure, setFailure] = React.useState<AuthFailure | null>(null);
  const [sentTo, setSentTo] = React.useState<string | null>(null);
  const [resentAt, setResentAt] = React.useState<string | null>(null);
  const [limited, setLimited] = React.useState<AuthFailure | null>(null);
  const wait = useCountdown();

  async function send(address: string): Promise<AuthFailure | null> {
    return attempt((fetchOptions) => requestPasswordReset({ email: address, fetchOptions }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !online) return;
    setTouched(true);
    const parsed = forgotSchema.safeParse({ email });
    if (!parsed.success) return;
    setBusy(true);
    setFailure(null);
    const result = await send(parsed.data.email);
    setBusy(false);
    if (result) {
      setFailure(result);
      return;
    }
    setSentTo(parsed.data.email);
    setResentAt(null);
    setLimited(null);
    wait.start(RESEND_SECONDS);
  }

  async function resend() {
    if (!sentTo || busy || !online || wait.left > 0) return;
    setBusy(true);
    setFailure(null);
    const result = await send(sentTo);
    setBusy(false);
    if (result?.code === 'RATE_LIMITED') {
      setLimited(result);
      return;
    }
    if (result) {
      setFailure(result);
      return;
    }
    setResentAt(new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }));
    wait.start(RESEND_SECONDS);
  }

  const offlineNote = !online ? (
    <FormNote tone="warn" title={authErrorCopy.NETWORK.message}>
      {authErrorCopy.NETWORK.detail}
    </FormNote>
  ) : null;

  if (sentTo) {
    const minutes = limited?.retryAfter ? Math.max(1, Math.ceil(limited.retryAfter / 60)) : 15;
    return (
      <>
        <AuthTop
          onBack={() => {
            setSentTo(null);
            setFailure(null);
          }}
        />
        <BigIcon>
          <Mail />
        </BigIcon>
        <AuthHeading>Check your email</AuthHeading>
        <Lede>
          If <MailAddr>{sentTo}</MailAddr> has a Trackr account, a link to set a new password is on
          its way. It works for 1 hour.
        </Lede>
        <Announce>
          {limited ? (
            <FormNote tone="warn" title="Too many links asked for" className="mt-5">
              Try again in {minutes} {minutes === 1 ? 'minute' : 'minutes'}. The last link still
              works until it expires.
            </FormNote>
          ) : failure ? (
            <FormNote tone="warn" title={failure.message} className="mt-5">
              {failure.detail}
            </FormNote>
          ) : resentAt ? (
            <FormNote tone="good" title={`Sent again at ${resentAt}`} className="mt-5">
              Check spam if it isn&apos;t there in a minute.
            </FormNote>
          ) : null}
        </Announce>
        <AuthFoot>
          {offlineNote}
          <Button asChild pill className="w-full lg:hidden">
            <a href="mailto:">
              <Mail />
              Open mail app
            </a>
          </Button>
          <Button
            pill
            variant="secondary"
            className="w-full"
            loading={busy}
            disabled={!online || wait.left > 0 || limited !== null}
            onClick={resend}
          >
            {wait.left > 0 ? `Resend in ${wait.left} s` : 'Resend link'}
          </Button>
          <Alt>
            <Link href="/signin">Back to sign in</Link>
          </Alt>
        </AuthFoot>
      </>
    );
  }

  const note = offlineNote ? null : failure;
  return (
    <>
      <AuthTop back="/signin" />
      <AuthHeading>Reset your password</AuthHeading>
      <Lede>Enter your account&apos;s email. We&apos;ll send a link to choose a new password.</Lede>
      <form onSubmit={submit} noValidate className="flex flex-1 flex-col">
        <FormBody>
          <EmailField
            id="email"
            value={email}
            onChange={(v) => {
              setEmail(v);
              if (failure) setFailure(null);
            }}
            touched={touched}
            onBlur={() => email && setTouched(true)}
            disabled={busy}
          />
        </FormBody>
        <AuthFoot>
          <Announce>
            {offlineNote}
            {note ? (
              <FormNote tone="warn" title={note.message}>
                {note.detail}
              </FormNote>
            ) : null}
          </Announce>
          <Button
            type="submit"
            pill
            className="w-full"
            loading={busy}
            disabled={!online || (!busy && email === '')}
          >
            {busy ? 'Sending' : 'Send link'}
          </Button>
          <Alt>
            <Link href="/signin">Back to sign in</Link>
          </Alt>
        </AuthFoot>
      </form>
    </>
  );
}
