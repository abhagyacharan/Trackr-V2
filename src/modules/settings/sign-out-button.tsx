'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { signOut } from '@/lib/auth-client';
import { clearOfflineData } from '@/modules/offline/clear';
import { useOfflineEngine } from '@/modules/offline/provider';
import { Button } from '@/components/ui/button';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { FOCUS } from '@/components/ui/styles';
import { cn } from '@/lib/cn';

/** "N sets haven't synced yet." */
function unsyncedTitle(n: number): string {
  return n === 1 ? "1 set hasn't synced yet" : `${n} sets haven't synced yet`;
}

/**
 * The Sign out row of 4a: a plain row (not red), then home. Sign-out clears this user's offline
 * data, after a last sync; if sets are still waiting (or failed), it asks before losing them.
 */
export function SignOutButton() {
  const router = useRouter();
  const userId = useOfflineEngine()?.userId;
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const [unsynced, setUnsynced] = React.useState(0);
  const [asking, setAsking] = React.useState(false);

  /** Sign out on the server, then delete what is left on this device (nothing to lose by then). */
  async function finish() {
    const res = await signOut();
    if (res.error) throw new Error('sign out failed');
    if (userId) await clearOfflineData(userId, { force: true });
    router.replace('/');
    router.refresh();
  }

  async function run() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      // Signing out needs the server; offline, stop here and keep everything.
      if (!navigator.onLine) throw new Error('offline');
      if (userId) {
        // A last sync; nothing is deleted while sets are still waiting or failed.
        const r = await clearOfflineData(userId);
        if (!r.cleared) {
          setUnsynced(r.pending + r.failed);
          setAsking(true);
          setBusy(false);
          return;
        }
      }
      await finish();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  async function anyway() {
    setAsking(false);
    setBusy(true);
    setFailed(false);
    try {
      await finish();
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
      <ResponsiveSheet
        open={asking}
        onOpenChange={setAsking}
        title={`${unsyncedTitle(unsynced)}. Sign out anyway?`}
        description="They'll be lost on this device."
        showTitle
      >
        <div className="mt-2 flex flex-col gap-2 lg:flex-row-reverse lg:justify-start">
          <Button
            variant="danger"
            pill
            className="lg:min-h-12 lg:rounded-md lg:text-base lg:font-bold"
            onClick={anyway}
          >
            Sign out anyway
          </Button>
          <Button
            variant="ghost"
            pill
            className="lg:min-h-12 lg:rounded-md lg:text-base lg:font-bold"
            onClick={() => setAsking(false)}
          >
            Keep
          </Button>
        </div>
      </ResponsiveSheet>
    </>
  );
}
