'use client';

import * as React from 'react';
import { CircleAlert, CircleCheck } from '@/components/icons';
import { toast } from '@/components/ui/sonner';
import { FOCUS } from '@/components/ui/styles';
import { sendVerificationEmail } from '@/lib/auth-client';
import { cn } from '@/lib/cn';
import { useOnline } from '@/lib/use-online';
import type { SignInMethod } from '@/server/data/settings';

/** "Google and password", "Google" or "Password". */
export function methodsText(methods: SignInMethod[]): string {
  const google = methods.includes('google');
  const password = methods.includes('password');
  if (google && password) return 'Google and password';
  if (google) return 'Google';
  return 'Password';
}

/**
 * The 4a account card: the initial, the email (it wraps, never cut), how the user signs in and
 * whether the email is confirmed ("Not confirmed · Resend link"). On desktop it sits in the panel.
 */
export function AccountCard({
  email,
  name,
  methods,
  emailVerified,
  className,
}: {
  email: string;
  name: string;
  methods: SignInMethod[];
  emailVerified: boolean;
  className?: string;
}) {
  const online = useOnline();
  const [busy, setBusy] = React.useState(false);
  const [sent, setSent] = React.useState(false);
  const initial = (name.trim() || email).charAt(0).toUpperCase();

  async function resend() {
    if (busy || !online) return;
    setBusy(true);
    try {
      const res = await sendVerificationEmail({ email, callbackURL: '/verify' });
      if (res.error) throw new Error('send failed');
      setSent(true);
    } catch {
      toast.error("Couldn't send the link", {
        description: 'Check your connection and try again.',
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div data-card="" className={cn('rounded-md bg-surface px-4 py-4', className)}>
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="grid size-12 shrink-0 place-items-center rounded-full bg-well font-display text-num-chip font-black"
        >
          {initial}
        </span>
        <div className="min-w-0">
          <p className="font-extrabold [overflow-wrap:anywhere]">{email}</p>
          <p className="text-sm text-muted">{methodsText(methods)}</p>
          {emailVerified ? (
            <p className="inline-flex items-center gap-1 text-sm font-bold text-good">
              <CircleCheck size={16} />
              Email confirmed
            </p>
          ) : (
            <p className="flex flex-wrap items-center gap-x-1 text-sm font-bold text-warning">
              <CircleAlert size={16} />
              Not confirmed ·{' '}
              {sent ? (
                <span role="status">Link sent</span>
              ) : (
                <button
                  type="button"
                  onClick={resend}
                  disabled={busy || !online}
                  className={cn(
                    'rounded-sm underline underline-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
                    FOCUS,
                  )}
                >
                  {busy ? 'Sending…' : 'Resend link'}
                </button>
              )}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
