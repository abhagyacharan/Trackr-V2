import { requireUser } from '@/server/auth/session';

// Everything in this group is signed-in only. The proxy checks the cookie; this checks the session.
export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return children;
}
