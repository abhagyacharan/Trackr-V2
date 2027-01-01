'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Activity, CircleAlert, CircleCheck, RefreshCw, TriangleAlert } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { OfflineNote } from '@/components/ui/offline-note';
import { useOnline } from '@/lib/use-online';
import type { ActivitySyncResult, GoogleConnectionDto } from '@/modules/activity/types';
import { ACTIVITY_KEY } from '@/modules/offline/activity-read';
import { KeepPageOffline } from '@/modules/offline/keep-page-offline';
import { useOfflineEngine } from '@/modules/offline/provider';
import { SubPage } from '@/modules/split/components/sub-page';
import {
  connectionKind,
  formatClock,
  formatStamp,
  formatWhen,
  type ConnectionKind,
} from './connection-view';
import { DisconnectSheet } from './disconnect-sheet';

const ACTIVITY = 'Steps, active minutes, calories, distance';
const SLEEP = 'sleep';
const HEART = 'resting heart rate, HRV';
const READS_ALL = `${ACTIVITY}, ${SLEEP}, ${HEART}`;
const NEVER_READS = 'Heart rate outside your activities, location, weight, anything else';

/** Activity plus what the person allowed on Google's page. */
function readsOf(grants: GoogleConnectionDto['grants']): string {
  return [ACTIVITY, grants.sleep ? SLEEP : null, grants.heart ? HEART : null]
    .filter(Boolean)
    .join(', ');
}

/** What was left unticked, or null when nothing is missing. */
function notAllowedOf(grants: GoogleConnectionDto['grants']): string | null {
  const parts = [grants.sleep ? null : SLEEP, grants.heart ? null : HEART];
  const text = parts.filter(Boolean).join(', ');
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : null;
}
const CONNECT = '/api/google/connect';

type SyncState = { state: 'idle' } | { state: 'syncing' } | { state: 'failed' };

const NONE: GoogleConnectionDto = {
  status: 'none',
  googleEmail: null,
  lastSyncedAt: null,
  accessEndsAt: null,
  lastError: null,
  syncedDays: { count: 0, first: null, last: null },
  grants: { sleep: false, heart: false },
};

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 bg-surface px-4 py-3 text-sm">
      <dt className="font-semibold text-muted">{label}</dt>
      <dd className="m-0 text-right font-bold [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

/**
 * 4f Google and Fitbit: the connection's status in words and an icon, what Trackr reads, the
 * last sync and when Google ends access; Sync now, Connect / Reconnect (the blue activity
 * button) and Disconnect (red outline, opens 4g). `enabled` is false when this server has no
 * Health API client: then there is nothing to connect.
 */
export function GoogleSettings({
  initial,
  timeZone,
  enabled,
}: {
  initial: GoogleConnectionDto;
  timeZone: string;
  enabled: boolean;
}) {
  const router = useRouter();
  const engine = useOfflineEngine();
  const online = useOnline();
  const [connection, setConnection] = React.useState(initial);
  const [sync, setSync] = React.useState<SyncState>({ state: 'idle' });
  const [syncedAt, setSyncedAt] = React.useState<string | null>(null);
  const [confirming, setConfirming] = React.useState(false);

  const kind: ConnectionKind = connectionKind(connection);
  const syncing = sync.state === 'syncing';

  async function syncNow() {
    if (syncing) return;
    setSync({ state: 'syncing' });
    setSyncedAt(null);
    try {
      const res = await fetch('/api/activity/sync', { method: 'POST' });
      const body = (await res.json().catch(() => null)) as {
        ok?: boolean;
        data?: ActivitySyncResult;
      } | null;
      if (!res.ok || !body?.ok || !body.data) throw new Error('sync failed');
      const { status, lastSyncedAt, error } = body.data;
      setConnection((c) => ({ ...c, status, lastSyncedAt, lastError: error }));
      setSync({ state: 'idle' });
      if (status === 'active' && !error && lastSyncedAt) setSyncedAt(lastSyncedAt);
      else if (status === 'active') setSync({ state: 'failed' });
      router.refresh();
    } catch {
      setSync({ state: 'failed' });
    }
  }

  const status = {
    connected: {
      Icon: CircleCheck,
      tone: 'text-good',
      title: 'Connected',
      detail: 'Fitbit data comes in through your Google account.',
    },
    expired: {
      Icon: TriangleAlert,
      tone: 'text-warning',
      title: 'Needs reconnecting',
      detail: `Google ended access${
        connection.accessEndsAt ? ` on ${formatWhen(connection.accessEndsAt, timeZone)}` : ''
      }. Your synced days are kept.`,
    },
    none: {
      Icon: Activity,
      tone: 'text-act',
      title: 'Not connected',
      detail: enabled
        ? 'Connect to see steps and activity next to your gym days.'
        : "Fitbit isn't set up on this server.",
    },
    failed: {
      Icon: CircleAlert,
      tone: 'text-bad',
      title: 'Sync failed',
      // The nightly run retries only active connections; an error row waits for a tap.
      detail:
        connection.status === 'error'
          ? "We couldn't get your Fitbit data. Try again now, or reconnect."
          : "We couldn't get your Fitbit data. We'll try again tonight, or try now.",
    },
  }[kind];

  const lastSynced = connection.lastSyncedAt
    ? formatStamp(connection.lastSyncedAt, timeZone)
    : 'Not yet';

  const syncButton = (
    <Button
      variant="secondary"
      block
      loading={syncing}
      disabled={!online}
      onClick={() => void syncNow()}
      {...(kind === 'failed' ? { pill: true } : {})}
    >
      {syncing ? (
        'Syncing'
      ) : syncedAt ? (
        <>
          <CircleCheck aria-hidden="true" />
          Synced {formatClock(syncedAt, timeZone)}
        </>
      ) : (
        <>
          <RefreshCw aria-hidden="true" />
          {kind === 'failed' ? 'Try again' : 'Sync now'}
        </>
      )}
    </Button>
  );
  const disconnect = (label: string, ghost = false) => (
    <Button
      variant={ghost ? 'ghost' : 'danger'}
      block
      disabled={!online}
      className={ghost ? 'text-bad' : undefined}
      onClick={() => setConfirming(true)}
    >
      {label}
    </Button>
  );
  const connect = (label: string) =>
    online ? (
      <Button asChild variant="act" pill block>
        <a href={CONNECT}>{label}</a>
      </Button>
    ) : (
      <Button variant="act" pill block disabled>
        {label}
      </Button>
    );

  const notAllowed = notAllowedOf(connection.grants);
  const partial = kind === 'connected' && notAllowed !== null;

  const foot =
    kind === 'connected' ? (
      <>
        {partial && enabled ? connect('Add sleep and heart rate') : null}
        <div className="grid grid-cols-2 gap-2">
          {disconnect('Disconnect')}
          {syncButton}
        </div>
      </>
    ) : kind === 'expired' ? (
      <>
        {enabled ? connect('Reconnect Fitbit') : null}
        {disconnect('Disconnect and delete data', true)}
      </>
    ) : kind === 'failed' ? (
      <>
        {syncButton}
        {disconnect('Disconnect', true)}
      </>
    ) : enabled ? (
      connect('Connect Fitbit')
    ) : null;

  return (
    <>
      <KeepPageOffline />
      <SubPage title="Fitbit" lede="Google and Fitbit" foot={foot}>
        {online ? null : (
          <OfflineNote className="mb-3">
            Connecting and syncing need a connection. Your synced days are still on Activity.
          </OfflineNote>
        )}
        <div className="flex items-center gap-3 rounded-md bg-surface p-4">
          <status.Icon aria-hidden="true" className={`size-6 shrink-0 ${status.tone}`} />
          <div>
            <p className="text-lg font-extrabold">{status.title}</p>
            <p className="text-sm text-muted">{status.detail}</p>
          </div>
        </div>

        <dl className="mt-3 grid gap-[2px] overflow-hidden rounded-md bg-background">
          {connection.googleEmail ? (
            <Row label="Google account">{connection.googleEmail}</Row>
          ) : null}
          <Row label="Reads">{kind === 'none' ? READS_ALL : readsOf(connection.grants)}</Row>
          {(kind === 'connected' || kind === 'failed') && notAllowed ? (
            <Row label="Not allowed">{notAllowed}</Row>
          ) : null}
          {kind === 'none' ? <Row label="Never reads">{NEVER_READS}</Row> : null}
          {kind !== 'none' ? (
            <Row label={kind === 'failed' ? 'Last good sync' : 'Last synced'}>
              {syncing ? 'Syncing…' : lastSynced}
            </Row>
          ) : null}
          {(kind === 'connected' || kind === 'failed') && connection.accessEndsAt ? (
            <Row label="Access ends">
              {formatWhen(connection.accessEndsAt, timeZone)} · reconnect weekly while Trackr is in
              testing
            </Row>
          ) : null}
        </dl>

        {sync.state === 'failed' && kind !== 'failed' ? (
          <p role="alert" className="mx-1 mt-3 text-sm font-semibold text-bad">
            Couldn&apos;t sync. Check your connection and try again.
          </p>
        ) : null}
      </SubPage>
      <DisconnectSheet
        open={confirming}
        onOpenChange={setConfirming}
        syncedDays={connection.syncedDays}
        onDisconnected={() => {
          setConnection({ ...NONE });
          setSync({ state: 'idle' });
          setSyncedAt(null);
          // The deleted days must not stay readable offline on 3a.
          engine?.deleteCache(ACTIVITY_KEY);
          router.refresh();
        }}
      />
    </>
  );
}
