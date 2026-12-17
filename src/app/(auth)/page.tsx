import type { Metadata } from 'next';
import { FADE_COLUMN, FadeIn } from '@/components/ui/fade-in';
import { LoadedBar } from '@/components/loaded-bar';
import { toAuthError } from '@/lib/auth-errors';
import { isGoogleEnabled } from '@/server/auth/auth';
import { AuthHeading, AuthTop, Lede } from '@/modules/auth/components/chrome';
import { WelcomeActions } from '@/modules/auth/components/welcome-actions';
import { one, type SearchParams } from '@/modules/auth/search-params';
import { safeNext } from '@/lib/safe-next';
import { CircleCheck } from '@/components/icons';

export const metadata: Metadata = { title: 'Trackr: log the number you beat' };

/** 0a Welcome. */
export default async function WelcomePage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const code = one(params.error);
  const error = code ? toAuthError(code) : null;
  const next = one(params.next);
  const deleted = one(params.deleted) === '1';
  return (
    <FadeIn className={FADE_COLUMN}>
      <AuthTop />
      {deleted ? (
        <div
          role="status"
          className="mb-2 flex items-start gap-3 rounded-md bg-well px-4 py-3 text-sm font-semibold"
        >
          <CircleCheck className="mt-px shrink-0 text-good" />
          <div>
            <p>Your account and data are deleted</p>
            <p className="mt-[2px] font-medium text-muted">
              A confirmation email is on its way. Backups age out within 30 days.
            </p>
          </div>
        </div>
      ) : null}
      <LoadedBar
        variant="hero"
        weeks={0}
        done={0}
        target={0}
        days={[]}
        className="mt-2 mb-[28px]"
      />
      <AuthHeading>Log the number you beat</AuthHeading>
      <Lede>
        Two taps between sets. Trackr follows the split you actually train and{' '}
        <b>forgives the days you miss</b>.
      </Lede>
      <WelcomeActions
        google={isGoogleEnabled()}
        next={next ? safeNext(next) : undefined}
        error={error ? { title: error.message, detail: error.detail } : null}
      />
    </FadeIn>
  );
}
