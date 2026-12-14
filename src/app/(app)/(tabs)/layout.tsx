import { redirect } from 'next/navigation';
import { AppShell } from '@/components/shell/app-shell';
import { Toaster } from '@/components/ui/sonner';
import { requireUser } from '@/server/auth/session';
import { getOnboardingState } from '@/server/data/onboarding';

/**
 * The four tabs share this layout, so the shell (the island and its sliding pill, the desktop
 * panel) is rendered once and stays mounted while the tabs change. Pages put their desktop panel
 * content in with <ShellPanel>. Signed-in pages outside the tabs (onboarding) live beside this
 * group and get no shell. The session check is in (app)/layout.tsx; a signed-in user who has not
 * finished onboarding is sent to the step they left, from any tab page.
 */
export default async function TabsLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const { step } = await getOnboardingState(user.id);
  if (step) redirect(`/onboarding/${step}`);
  return (
    <AppShell>
      {children}
      <Toaster />
    </AppShell>
  );
}
