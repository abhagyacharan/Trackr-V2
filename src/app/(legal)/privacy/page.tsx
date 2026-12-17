import type { Metadata } from 'next';
import { PrivacyPolicy } from '@/modules/legal/privacy-policy';
import { contactEmail } from '@/server/env';

export const metadata: Metadata = { title: 'Privacy · Trackr' };

// The contact address comes from the server's env at request time, not from the build.
export const dynamic = 'force-dynamic';

export default function PrivacyPage() {
  return <PrivacyPolicy contact={contactEmail()} />;
}
