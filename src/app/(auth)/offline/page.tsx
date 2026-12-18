import type { Metadata } from 'next';
import { FADE_COLUMN } from '@/components/ui/fade-column';
import { FadeIn } from '@/components/ui/fade-in';
import { CloudOff } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { AuthFoot, AuthHeading, AuthTop, BigIcon, Lede } from '@/modules/auth/components/chrome';
import { RetryButton } from '@/modules/offline/retry-button';

export const metadata: Metadata = { title: 'Offline · Trackr' };

// Built once and precached by the service worker: it is what a page that was never saved on
// the phone opens as when there is no signal (sw.ts, fallbacks).
export const dynamic = 'force-static';

/**
 * 9a, offline state. A plain <a> to Today, not <Link>: offline the client router cannot fetch
 * the page, and the worker answers a full navigation from the saved copy.
 */
export default function OfflinePage() {
  return (
    <FadeIn className={FADE_COLUMN}>
      <AuthTop />
      <BigIcon>
        <CloudOff aria-hidden="true" />
      </BigIcon>
      <AuthHeading>You&apos;re offline</AuthHeading>
      <Lede>
        This page isn&apos;t saved on your phone yet. Today works offline: log your sets there and
        they sync later.
      </Lede>
      <AuthFoot>
        <Button asChild pill className="w-full">
          <a href="/today">Go to Today</a>
        </Button>
        <RetryButton />
      </AuthFoot>
    </FadeIn>
  );
}
