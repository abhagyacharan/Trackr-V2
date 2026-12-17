import type { Metadata } from 'next';
import { Terms } from '@/modules/legal/terms';
import { contactEmail } from '@/server/env';

export const metadata: Metadata = { title: 'Terms · Trackr' };

// The contact address comes from the server's env at request time, not from the build.
export const dynamic = 'force-dynamic';

export default function TermsPage() {
  return <Terms contact={contactEmail()} />;
}
