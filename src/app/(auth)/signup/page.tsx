import type { Metadata } from 'next';
import { FADE_COLUMN } from '@/components/ui/fade-column';
import { FadeIn } from '@/components/ui/fade-in';
import { safeNext } from '@/lib/safe-next';
import { isGoogleEnabled } from '@/server/auth/auth';
import { AuthHeading, AuthTop, Lede } from '@/modules/auth/components/chrome';
import { SignUpForm } from '@/modules/auth/components/sign-up-form';
import { one, type SearchParams } from '@/modules/auth/search-params';

export const metadata: Metadata = { title: 'Create your account · Trackr' };

/** 0b Sign up. */
export default async function SignUpPage({ searchParams }: { searchParams: SearchParams }) {
  const next = one((await searchParams).next);
  return (
    <FadeIn className={FADE_COLUMN}>
      <AuthTop back="/" />
      <AuthHeading>Create your account</AuthHeading>
      <Lede>Your log, PRs and streak, on any phone you sign in on.</Lede>
      <SignUpForm google={isGoogleEnabled()} next={next ? safeNext(next) : undefined} />
    </FadeIn>
  );
}
