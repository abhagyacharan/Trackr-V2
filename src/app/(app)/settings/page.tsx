import type { Metadata } from 'next';
import { TabRootPage } from '@/components/shell/tab-root-page';
import { SignOutButton } from '@/modules/settings/sign-out-button';
import { requireUser } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Settings · Trackr' };

export default async function SettingsPage() {
  await requireUser('/settings');
  return (
    <TabRootPage title="Settings" active="settings">
      <div className="mt-6 lg:max-w-[680px]">
        <SignOutButton />
      </div>
    </TabRootPage>
  );
}
