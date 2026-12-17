import type { Metadata } from 'next';
import { FadeIn } from '@/components/ui/fade-in';
import { GoogleSettings } from '@/modules/settings/google/google-settings';
import { requireUser } from '@/server/auth/session';
import { getGoogleConnection } from '@/server/data/activity';
import { env, features } from '@/server/env';
import { getProfile } from '@/server/data/profile';

export const metadata: Metadata = { title: 'Google and Fitbit · Trackr' };

/** 4f Google and Fitbit: the connection, what is read, last sync; Sync now, Connect, Disconnect. */
export default async function GooglePage() {
  const user = await requireUser('/settings/google');
  const [connection, profile] = await Promise.all([
    getGoogleConnection(user.id),
    getProfile(user.id),
  ]);
  return (
    <FadeIn>
      <GoogleSettings
        initial={connection}
        timeZone={profile.timeZone}
        enabled={features(env).health}
      />
    </FadeIn>
  );
}
