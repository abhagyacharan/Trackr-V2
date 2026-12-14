'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { signOut } from '@/lib/auth-client';
import { clearOfflineData } from '@/modules/offline/clear';
import { FOCUS } from '@/components/ui/styles';
import { cn } from '@/lib/cn';

/** The Sign out row of 4a: a plain row (not red), then home. */
export function SignOutButton() {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState(false);

  async function run() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      // Signing out needs the server; offline, stop here so the unsynced queue is not lost.
      if (!navigator.onLine) throw new Error('offline');
      // The cache, the queue and the offline pages hold this user's data: gone before the
      // session (a last short sync attempt first, inside clearOfflineData).
      await clearOfflineData();
      const res = await signOut();
      if (res.error) throw new Error('sign out failed');
      router.replace('/');
      router.refresh();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <>
      <div className="grid gap-[2px] overflow-hidden rounded-md bg-background [&>*]:bg-surface">
        <button
          type="button"
          onClick={run}
          disabled={busy}
          aria-busy={busy || undefined}
          className={cn(
            'flex min-h-[56px] w-full items-center gap-3 px-4 py-2 text-left text-base text-ink',
            busy && 'cursor-progress',
            FOCUS,
          )}
        >
          <span className="grid size-[36px] shrink-0 place-items-center rounded-sm bg-well text-muted">
            <LogOut aria-hidden="true" size={20} strokeWidth={2} />
          </span>
          <span className="min-w-0 flex-1 leading-[1.25] font-bold">
            {busy ? 'Signing out…' : 'Sign out'}
          </span>
        </button>
      </div>
      {failed ? (
        <p role="alert" className="mt-3 px-1 text-sm font-semibold text-bad">
          Couldn&apos;t sign out. Check your connection, then try again.
        </p>
      ) : null}
    </>
  );
}
