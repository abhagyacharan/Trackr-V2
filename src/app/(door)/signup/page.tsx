import type { Metadata } from 'next';
import { safeNext } from '@/lib/safe-next';
import { isGoogleEnabled } from '@/server/auth/auth';
import { AuthHeading, Lede } from '@/modules/auth/components/chrome';
import { Door } from '@/modules/auth/components/door';
import { SignUpForm } from '@/modules/auth/components/sign-up-form';
import { one, type SearchParams } from '@/modules/auth/search-params';

export const metadata: Metadata = { title: 'Create your account · Trackr' };

/** 0b Sign up. */
export default async function SignUpPage({ searchParams }: { searchParams: SearchParams }) {
  const next = one((await searchParams).next);
  return (
    <Door tone="yellow" screen="today" says="Log the number you beat.">
      <AuthHeading>Create your account</AuthHeading>
      <Lede>Free, and about a minute from your first set.</Lede>
      <SignUpForm google={isGoogleEnabled()} next={next ? safeNext(next) : undefined} />
    </Door>
  );
}
