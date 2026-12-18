import type { Metadata } from 'next';
import { FADE_COLUMN } from '@/components/ui/fade-column';
import { FadeIn } from '@/components/ui/fade-in';
import { safeNext } from '@/lib/safe-next';
import { isGoogleEnabled } from '@/server/auth/auth';
import { AuthHeading, AuthTop, Lede } from '@/modules/auth/components/chrome';
import { SignInForm } from '@/modules/auth/components/sign-in-form';
import { one, type SearchParams } from '@/modules/auth/search-params';

export const metadata: Metadata = { title: 'Sign in · Trackr' };

/** 0d Sign in (and its session-expired state, `?expired=1`). */
export default async function SignInPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const next = one(params.next);
  const expired = one(params.expired) === '1';
  return (
    <FadeIn className={FADE_COLUMN}>
      <AuthTop back="/" />
      <AuthHeading>Sign in</AuthHeading>
      <Lede>
        {expired
          ? 'Your session ended. Sign in to carry on where you were.'
          : 'Welcome back. Your split is where you left it.'}
      </Lede>
      <SignInForm google={isGoogleEnabled()} next={next ? safeNext(next) : undefined} />
    </FadeIn>
  );
}
