import type { Metadata } from 'next';
import { getUser } from '@/server/auth/session';
import { SignedOutFrame } from '@/modules/status/frame';
import { NotFoundBody } from '@/modules/status/status-page';

export const metadata: Metadata = { title: 'Not found · Trackr' };

/**
 * 9a, not found: unknown URLs and every notFound() in the app (no group has its own
 * not-found.tsx, so a missing or not-owned id inside the tabs lands here too). Drawn in the
 * signed-out look, outside the shell, as the prototype shows. The page never says whether the
 * thing exists for someone else; only the button changes with sign-in.
 */
export default async function NotFound() {
  // A failing session lookup must not turn a 404 into a 500: treat it as signed out.
  const user = await getUser().catch(() => null);
  return (
    <SignedOutFrame>
      <NotFoundBody signedIn={user != null} />
    </SignedOutFrame>
  );
}
