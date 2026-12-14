import { AppShell } from '@/components/shell/app-shell';
import { Toaster } from '@/components/ui/sonner';

/**
 * The four tabs share this layout, so the shell (the island and its sliding pill, the desktop
 * panel) is rendered once and stays mounted while the tabs change. Pages put their desktop panel
 * content in with <ShellPanel>. Signed-in pages outside the tabs (onboarding) live beside this
 * group and get no shell. The session check is in (app)/layout.tsx.
 */
export default function TabsLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell>
      {children}
      <Toaster />
    </AppShell>
  );
}
