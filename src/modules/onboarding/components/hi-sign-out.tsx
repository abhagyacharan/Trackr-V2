'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { signOut } from '@/lib/auth-client';
import { clearOfflineData } from '@/modules/offline/clear';

/**
 * The small Sign out at the top right of 0w, for the wrong account: signs out on the server,
 * clears this device's offline store and goes home.
 */
export function HiSignOut() {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState(false);

  async function run() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const res = await signOut();
      if (res.error) throw new Error('sign out failed');
      // As 4a's Sign out: the device's offline store goes too (kept only if something still waits).
      await clearOfflineData();
      router.replace('/');
      router.refresh();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <>
      <Button variant="ghost" size="sm" onClick={run} disabled={busy} aria-busy={busy || undefined}>
        Sign out
      </Button>
      {failed ? (
        <span role="alert" className="sr-only">
          Couldn&apos;t sign out. Check your connection, then try again.
        </span>
      ) : null}
    </>
  );
}
