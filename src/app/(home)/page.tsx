import type { Metadata } from 'next';
import { toAuthError } from '@/lib/auth-errors';
import { safeNext } from '@/lib/safe-next';
import { one, type SearchParams } from '@/modules/auth/search-params';
import { LandingPage } from '@/modules/landing/landing-page';
import { isGoogleEnabled } from '@/server/auth/auth';
import { contactEmail, env } from '@/server/env';

const title = 'Trackr: log the number you beat';
const description =
  'A gym log for people who lift. Two taps between sets, a PR that flags itself, and a streak that forgives the days you miss. Free, installs like an app.';

/** Read at request time: the link preview needs the site's own address, which the build has not. */
export function generateMetadata(): Metadata {
  const image = {
    url: '/landing/preview.jpg',
    width: 1200,
    height: 630,
    alt: 'Log the number you beat, next to two Trackr screens: a bench press chart and today’s workout',
  };
  return {
    metadataBase: new URL(env.BETTER_AUTH_URL),
    title,
    description,
    openGraph: { type: 'website', siteName: 'Trackr', title, description, images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  };
}

/**
 * 0a Home: the website at / for signed-out visitors (signed-in visitors go to /today in the
 * proxy). `?error=` (a failed Google sign-in), `?deleted=1` (after deleting an account) and
 * `?next=` work as on the old 0a.
 */
export default async function HomePage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const code = one(params.error);
  const error = code ? toAuthError(code) : null;
  const next = one(params.next);
  return (
    <LandingPage
      google={isGoogleEnabled()}
      next={next ? safeNext(next) : undefined}
      error={error ? { title: error.message, detail: error.detail } : null}
      deleted={one(params.deleted) === '1'}
      contact={contactEmail()}
      host={new URL(env.BETTER_AUTH_URL).host}
    />
  );
}
