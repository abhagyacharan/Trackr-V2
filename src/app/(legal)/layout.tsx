import { AuthTop } from '@/modules/auth/components/chrome';
import { SignedOutFrame } from '@/modules/status/frame';
import { getUser } from '@/server/auth/session';

/**
 * /privacy and /terms: public reading pages in the signed-out look of 0a, readable signed in or
 * out (the proxy does not match them). Back goes to Settings, where a signed-in user finds the
 * links, or to 0a.
 */
export default async function LegalLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser().catch(() => null);
  return (
    <SignedOutFrame width="read">
      <AuthTop back={user ? '/settings' : '/'} />
      {children}
    </SignedOutFrame>
  );
}
