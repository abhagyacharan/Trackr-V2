'use client';

import * as React from 'react';
import { CircleAlert } from '@/components/icons';
import { Alert, AlertContent } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { useIsDesktop } from '@/components/use-media-query';
import { haptic } from '@/lib/haptics';
import { disconnectGoogle } from '@/modules/activity/actions';
import { Trash } from '@/modules/activity/components/icons';
import type { GoogleConnectionDto } from '@/modules/activity/types';
import { formatRange } from './connection-view';

/**
 * 4g Disconnect: a sheet on the phone, a dialog on desktop. Says how many synced days go (and
 * their range) and what stays; "Disconnecting" while the action runs; on failure it stays open
 * with an error and Try again. On success it closes and `onDisconnected` shows Not connected.
 */
export function DisconnectSheet({
  open,
  onOpenChange,
  syncedDays,
  onDisconnected,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  syncedDays: GoogleConnectionDto['syncedDays'];
  onDisconnected: () => void;
}) {
  const desktop = useIsDesktop();
  const [working, setWorking] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const { count, first, last } = syncedDays;

  function change(next: boolean) {
    if (working) return; // the action is running: keep the sheet until it answers
    if (!next) setFailed(false);
    onOpenChange(next);
  }

  async function run() {
    if (working) return;
    haptic('warning');
    setWorking(true);
    setFailed(false);
    try {
      const res = await disconnectGoogle({});
      if (!res.ok) {
        setFailed(true);
        return;
      }
      onOpenChange(false);
      onDisconnected();
    } catch {
      setFailed(true);
    } finally {
      setWorking(false);
    }
  }

  const goes =
    count > 0 ? (
      <>
        This deletes{' '}
        <b>
          {count} {count === 1 ? 'day' : 'days'}
        </b>{' '}
        of synced activity, sleep and heart rate
        {first && last ? ` (${formatRange(first, last)})` : ''} from Trackr and ends Trackr&apos;s
        access to your Google account.
      </>
    ) : (
      <>This ends Trackr&apos;s access to your Google account. No synced days are stored.</>
    );

  const confirm = (
    <Button
      variant="danger"
      pill={!desktop}
      block={!desktop}
      loading={working}
      onClick={() => void run()}
    >
      {working ? null : <Trash aria-hidden="true" />}
      {working ? 'Disconnecting' : failed ? 'Try again' : 'Disconnect and delete data'}
    </Button>
  );
  const cancel = (
    <Button variant="ghost" block={!desktop} disabled={working} onClick={() => change(false)}>
      Cancel
    </Button>
  );

  return (
    <ResponsiveSheet open={open} onOpenChange={change} title="Disconnect Fitbit?" showTitle>
      <div className="px-1 pb-2">
        <p className="mt-2 text-base">{goes}</p>
        <p className="mt-2 text-sm text-muted">
          Your lifts, PRs, streak and habits stay. You can connect again later; the last 30 days
          sync back.
        </p>
        {failed ? (
          <Alert tone="bad" role="alert" className="mt-4">
            <CircleAlert />
            <AlertContent className="font-bold [&_p+p]:font-medium [&_p+p]:text-muted">
              <p>Couldn&apos;t disconnect</p>
              <p>Nothing was deleted. Check your connection and try again.</p>
            </AlertContent>
          </Alert>
        ) : null}
        <div className={desktop ? 'mt-6 flex justify-end gap-2' : 'mt-6 grid gap-2'}>
          {desktop ? (
            <>
              {cancel}
              {confirm}
            </>
          ) : (
            <>
              {confirm}
              {cancel}
            </>
          )}
        </div>
      </div>
    </ResponsiveSheet>
  );
}
