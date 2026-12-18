import type { Metadata } from 'next';
import { FADE_COLUMN } from '@/components/ui/fade-column';
import { FadeIn } from '@/components/ui/fade-in';
import Link from 'next/link';
import { Check } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { getUser } from '@/server/auth/session';
import {
  AuthFoot,
  AuthHeading,
  AuthTop,
  BigIcon,
  Lede,
  MailAddr,
} from '@/modules/auth/components/chrome';
import { VerifyResend } from '@/modules/auth/components/verify-actions';
import { one, type SearchParams } from '@/modules/auth/search-params';
import { Clock } from 'lucide-react';

export const metadata: Metadata = { title: 'Email confirmed · Trackr' };

/**
 * 0g Email verified: where Better Auth sends the verification link (`/verify`, or
 * `/verify?error=…`). A used link on an already verified account reads "Already confirmed".
 */
export default async function VerifyPage({ searchParams }: { searchParams: SearchParams }) {
  const error = one((await searchParams).error);
  const user = await getUser();

  // A signed-in account that is still unverified never sees "confirmed": it reached /verify
  // without a working link (for example after signing in to ask for a new one).
  const unverified = user !== null && !user.emailVerified;
  if ((error && !(user?.emailVerified && error === 'INVALID_TOKEN')) || unverified) {
    return (
      <FadeIn className={FADE_COLUMN}>
        <AuthTop />
        <BigIcon>
          <Clock aria-hidden="true" strokeWidth={2} />
        </BigIcon>
        <AuthHeading>This link has expired</AuthHeading>
        <Lede>
          Confirmation links work once, for 24 hours.{' '}
          {user ? (
            <>
              We&apos;ll send a fresh one to <MailAddr>{user.email}</MailAddr>.
            </>
          ) : (
            'Sign in and we will send a fresh one.'
          )}
        </Lede>
        <VerifyResend email={user?.email ?? null} />
      </FadeIn>
    );
  }

  const already = Boolean(error);
  return (
    <FadeIn className={FADE_COLUMN}>
      <AuthTop />
      <BigIcon tone="good">
        <Check />
      </BigIcon>
      <AuthHeading>{already ? 'Already confirmed' : 'Email confirmed'}</AuthHeading>
      <Lede>
        {user ? <MailAddr>{user.email}</MailAddr> : 'Your email'}{' '}
        {already
          ? 'was confirmed earlier. Nothing else to do.'
          : 'is confirmed. Password resets and account emails go there.'}
      </Lede>
      <AuthFoot>
        <Button asChild pill className="w-full">
          <Link href="/today">Continue to Today</Link>
        </Button>
      </AuthFoot>
    </FadeIn>
  );
}
