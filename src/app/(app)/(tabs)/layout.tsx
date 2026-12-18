import { redirect } from 'next/navigation';
import { AppShell } from '@/components/shell/app-shell';
import { ActivityDotProvider } from '@/components/shell/tabs';
import { Toaster } from '@/components/ui/sonner';
import { requireUser } from '@/server/auth/session';
import { getGoogleStatus } from '@/server/data/activity';
import { getOnboardingState, onboardingPath } from '@/server/data/onboarding';

/**
 * The four tabs share this layout, so the shell (the island and its sliding pill, the desktop
 * panel) is rendered once and stays mounted while the tabs change. Pages put their desktop panel
 * content in with <ShellPanel>. Signed-in pages outside the tabs (onboarding) live beside this
 * group and get no shell. The session check is in (app)/layout.tsx; a signed-in user who has not
 * finished onboarding is sent to the step they left, from any tab page.
 */
export default async function TabsLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [onboarding, googleStatus] = await Promise.all([
    getOnboardingState(user.id),
    getGoogleStatus(user.id),
  ]);
  const resume = onboardingPath(onboarding);
  if (resume) redirect(resume);
  return (
    <ActivityDotProvider expired={googleStatus === 'expired'}>
      <AppShell>
        {children}
        <Toaster />
      </AppShell>
    </ActivityDotProvider>
  );
}
