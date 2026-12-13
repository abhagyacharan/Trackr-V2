'use client';

import * as React from 'react';
import { Mail } from '@/components/icons';
import { Banner } from '@/components/ui/banner';
import { sendVerificationEmail } from '@/lib/auth-client';
import { toAuthError } from '@/lib/auth-errors';

type Status = 'idle' | 'sending' | 'sent' | 'limited' | 'failed';

const COPY: Record<Exclude<Status, 'idle' | 'sending'>, [string, string]> = {
  sent: ['Sent', 'Check your email for the new link.'],
  limited: ['Too many tries', 'Wait a minute, then press Resend again.'],
  failed: ["Couldn't send the link", 'Check your connection, then press Resend again.'],
};

/** 1a "Verify email": shown while the account's email is unconfirmed; Resend sends a new link. */
export function VerifyBanner({ email, className }: { email: string; className?: string }) {
  const [status, setStatus] = React.useState<Status>('idle');

  async function resend() {
    if (status === 'sending') return;
    setStatus('sending');
    try {
      const res = await sendVerificationEmail({ email, callbackURL: '/verify' });
      if (!res.error) setStatus('sent');
      else setStatus(toAuthError(res.error).code === 'RATE_LIMITED' ? 'limited' : 'failed');
    } catch {
      setStatus('failed');
    }
  }

  const [title, detail] =
    status === 'idle' || status === 'sending'
      ? ['Confirm your email', `We sent a link to ${email}.`]
      : COPY[status];

  return (
    <Banner
      tone="info"
      icon={<Mail />}
      className={className}
      action={{ label: status === 'sending' ? 'Sending…' : 'Resend', onClick: resend }}
    >
      <p>{title}</p>
      <p>{detail}</p>
    </Banner>
  );
}
