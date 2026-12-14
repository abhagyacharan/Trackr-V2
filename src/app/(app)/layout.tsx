import { headers } from 'next/headers';
import { PATH_HEADER } from '@/server/auth/route-guard';
import { requireUser } from '@/server/auth/session';

// Everything in this group is signed-in only. The proxy checks the cookie; this checks the session.
export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // requireUser runs the path through safeNext, so a forged header can only pick a local path.
  await requireUser((await headers()).get(PATH_HEADER) ?? undefined);
  return children;
}
