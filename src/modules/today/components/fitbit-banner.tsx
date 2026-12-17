import { TriangleAlert } from '@/components/icons';
import { Banner } from '@/components/ui/banner';
import { VerifyBanner } from '../verify-banner';

/** 1a "Fitbit needs reconnecting": Google ended access (Testing mode, every 7 days). */
export function FitbitBanner({ className }: { className?: string }) {
  return (
    <Banner
      tone="warning"
      icon={<TriangleAlert />}
      className={className}
      // A full page load: the route answers with a redirect to Google, not a page.
      action={{ label: 'Reconnect', href: '/api/google/connect' }}
    >
      <p>Fitbit needs reconnecting</p>
      <p>Google ends access every 7 days while Trackr is in testing.</p>
    </Banner>
  );
}

/**
 * The one account banner 1a shows, in the prototype's order: Fitbit reconnect, then verify
 * email. (The install hint is a sheet of its own, shown once.) Nothing while signed out.
 */
export function AccountBanner({
  fitbitReconnect,
  verified,
  signedOut,
  email,
  className,
}: {
  fitbitReconnect: boolean;
  verified: boolean;
  signedOut: boolean;
  email: string;
  className?: string;
}) {
  if (signedOut) return null;
  if (fitbitReconnect) return <FitbitBanner className={className} />;
  if (!verified) return <VerifyBanner email={email} className={className} />;
  return null;
}
