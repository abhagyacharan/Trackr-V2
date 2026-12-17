'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { signOut } from '@/lib/auth-client';
import { useOnline } from '@/lib/use-online';
import { clearOfflineData, syncBeforeSignOut } from '@/modules/offline/clear';
import { useOfflineEngine } from '@/modules/offline/provider';
import { Button } from '@/components/ui/button';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { FOCUS } from '@/components/ui/styles';
import { cn } from '@/lib/cn';

/**
 * "N sets haven't synced yet." Only sets the server rejected can be left at this point (a
 * rejected day choice or habit tick is dropped when it is rejected; nothing is kept to lose).
 */
function unsyncedTitle(n: number): string {
  return n === 1 ? "1 set hasn't synced yet" : `${n} sets haven't synced yet`;
}

/** What sign-out kept on the device because it was queued after the last sync. */
function keptNote(n: number): string {
  return n === 1
    ? "Signed out. 1 change on this device hasn't synced. It's kept here and syncs when you sign in again."
    : `Signed out. ${n} changes on this device haven't synced. They're kept here and sync when you sign in again.`;
}

/**
 * The Sign out row of 4a: a plain row (not red), then home (spec m2-progress-habits Q2).
 * - Offline: disabled, "Needs a connection" (signing out needs the server).
 * - Online: a last sync of everything waiting (sets, day choices, habit ticks). Anything still
 *   waiting stops it ("Couldn't sign out…") and nothing is deleted. Sets the server rejected
 *   can only be dropped behind "Sign out anyway?".
 * - `children` are more rows of the same group (4a puts Delete account under Sign out).
 * - The offline data is deleted only after the server signed out, and only if nothing is
 *   waiting then: another tab may have queued something after the last sync. If so it is kept
 *   on this device (it cannot sync until the user signs in again) and the row says so.
 */
export function SignOutButton({ children }: { children?: React.ReactNode }) {
  const router = useRouter();
  const userId = useOfflineEngine()?.userId;
  const online = useOnline();
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const [unsynced, setUnsynced] = React.useState(0);
  const [asking, setAsking] = React.useState(false);
  /** Signed out, but this many changes were queued meanwhile and kept on the device. */
  const [kept, setKept] = React.useState(0);

  function home() {
    router.replace('/');
    router.refresh();
  }

  /**
   * Sign out on the server, then delete what is left on this device: sets the server rejected
   * (the user agreed), never anything still waiting.
   */
  async function finish() {
    const res = await signOut();
    if (res.error) throw new Error('sign out failed');
    if (userId) {
      const r = await clearOfflineData(userId, { dropFailed: true });
      if (!r.cleared) {
        setKept(r.pending);
        setBusy(false);
        return;
      }
    }
    home();
  }

  /** A last sync; throws while anything is still waiting. Returns the rejected sets. */
  async function lastSync(): Promise<number> {
    if (!navigator.onLine) throw new Error('offline');
    if (!userId) return 0;
    const r = await syncBeforeSignOut(userId);
    if (r.pending > 0) throw new Error('still waiting');
    return r.failed;
  }

  async function run() {
    if (busy || !online) return;
    setBusy(true);
    setFailed(false);
    try {
      const rejected = await lastSync();
      if (rejected > 0) {
        setUnsynced(rejected);
        setAsking(true);
        setBusy(false);
        return;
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
      // Again: something may have been queued while the question was open.
      await lastSync();
      await finish();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  const disabled = busy || !online;

  if (kept > 0) {
    return (
      <div role="status" className="grid gap-3 rounded-md bg-surface px-4 py-3">
        <p className="text-sm font-semibold text-ink">{keptNote(kept)}</p>
        <Button pill onClick={home}>
          Continue
        </Button>
      </div>
    );
  }

  return (
    <>
      <div className="grid gap-[2px] overflow-hidden rounded-md bg-background [&>*]:bg-surface">
        <button
          type="button"
          onClick={run}
          disabled={disabled}
          aria-busy={busy || undefined}
          className={cn(
            'flex min-h-[56px] w-full items-center gap-3 px-4 py-2 text-left text-base text-ink',
            busy && 'cursor-progress',
            !online && !busy && 'cursor-not-allowed opacity-45',
            FOCUS,
          )}
        >
          <span className="grid size-[36px] shrink-0 place-items-center rounded-sm bg-well text-muted">
            <LogOut aria-hidden="true" size={20} strokeWidth={2} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block leading-[1.25] font-bold">
              {busy ? 'Signing out…' : 'Sign out'}
            </span>
            {!online && !busy ? (
              <span className="mt-[2px] block text-sm text-muted">Needs a connection</span>
            ) : null}
          </span>
        </button>
        {children}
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
