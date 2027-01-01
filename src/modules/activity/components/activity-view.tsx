'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CircleAlert, RefreshCw, SlidersHorizontal } from '@/components/icons';
import { ShellPanel } from '@/components/shell/shell-panel';
import { Alert, AlertAction, AlertContent } from '@/components/ui/alert';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyTitle } from '@/components/ui/empty';
import { ErrorCard } from '@/components/ui/error-card';
import { FadeIn } from '@/components/ui/fade-in';
import { cn } from '@/lib/cn';
import { useActivity } from '@/modules/offline/use-activity';
import { useWorkout } from '@/modules/offline/use-workouts';
import { OfflineBar, useNoDataFailed } from '@/modules/progress/components/parts';
import { ReadyTile } from '@/modules/today/components/ready-tile';
import { StartSheet } from '@/modules/workouts/components/start-sheet';
import type { ActivityDayValues, ActivityDto } from '../types';
import { RestingTile, SleepHeart } from './sleep-heart';
import { ActivityChart } from './activity-chart';
import { ActivityBlocks, ActivitySkeleton } from './activity-skeleton';
import { ActivityTiles } from './activity-tiles';
import { CONNECT_ERRORS, ConnectButton, ConnectCard, isConnectError } from './connect-card';
import {
  NO_HEALTH,
  hasAnyData,
  metaLine,
  shouldSyncOnOpen,
  syncedDay,
  syncedLabel,
} from './format';
import { Play } from './icons';
import { RecentActivities } from './recent';

// 3a Activity (flows/03-activity.md, screen 3a): how active I have been, next to my gym days.
// Reads through the offline client (useActivity): the cached copy at once, then the server's.
// On open it syncs with Fitbit when the last sync is missing or over an hour old, and always on
// the way back from Google (?connected=1, then dropped from the address). States: loading, not
// set up on this server, not connected (with Google's ?error=), first sync, no Fitbit data,
// filled, expired (reconnect, data kept), sync error (Retry), offline from the cache. Sleep and
// heart (M6) show only for what is granted: resting heart rate and Ready to train in the grid of
// tiles (HRV is in the chart and behind Ready), sleep on the row under it, the chart's menu and the day card's Night line. M8: Start activity under the
// title (it needs no Fitbit; the running bar takes its place while one runs) and the last three
// activities.

const TITLE = 'font-display font-black uppercase tracking-[.005em] text-ink';

const NONE: ActivityDayValues = {
  steps: null,
  activeMinutes: null,
  caloriesKcal: null,
  distanceM: null,
};

const MANAGE_HREF = '/settings/google';

type Shape = 'narrow' | 'wide';

export function ActivityView() {
  const { data, status, sync, syncing, retry } = useActivity();
  const workout = useWorkout();
  const [starting, setStarting] = React.useState(false);
  const params = useSearchParams();
  const connectedParam = params.get('connected') === '1';
  const errorParam = params.get('error');
  // Kept for this visit, then dropped from the address so a reload does not say it again.
  const [error] = React.useState(isConnectError(errorParam) ? errorParam : null);
  React.useEffect(() => {
    if (errorParam && !connectedParam) window.history.replaceState(null, '', '/activity');
  }, [errorParam, connectedParam]);
  const failed = useNoDataFailed(!!data, status);

  // The tab dot comes from the (tabs) layout, which a client navigation does not render again:
  // when a sync here changes the connection's status (say active → expired), refresh it.
  const router = useRouter();
  const seenStatus = React.useRef<string | null>(null);
  const connectionStatus = data?.connection.status ?? null;
  React.useEffect(() => {
    if (!connectionStatus) return;
    if (seenStatus.current && seenStatus.current !== connectionStatus) router.refresh();
    seenStatus.current = connectionStatus;
  }, [connectionStatus, router]);

  // The on-open sync: decided once per visit.
  const decided = React.useRef(false);
  const [syncTried, setSyncTried] = React.useState(false);
  // Back from Google: until the first sync is done, a copy saved before connecting (status
  // none) must not show the connect card again.
  const [fromGoogle] = React.useState(connectedParam);
  React.useEffect(() => {
    if (decided.current) return;
    if (connectedParam) {
      decided.current = true;
      window.history.replaceState(null, '', '/activity');
      void sync().finally(() => setSyncTried(true));
      return;
    }
    if (!data || status !== 'ready') return;
    decided.current = true;
    // (Never synced always syncs, so the first-sync view below always has a run to wait for.)
    if (shouldSyncOnOpen(data)) void sync().finally(() => setSyncTried(true));
  }, [connectedParam, data, status, sync]);

  // While one runs the bar is the way to it. Not known yet: wait, a start would end the other.
  const start = workout.running ? null : (
    <Button
      variant="act"
      block
      aria-haspopup="dialog"
      disabled={workout.status === 'loading'}
      onClick={() => setStarting(true)}
    >
      <Play />
      Start activity
    </Button>
  );
  const phoneStart = start ? <div className="mb-3 lg:hidden">{start}</div> : null;
  const sheet = <StartSheet open={starting} onOpenChange={setStarting} />;

  if (!data) {
    if (!failed) return <ActivitySkeleton />;
    return (
      <>
        <Header meta="" start={start} />
        <div className="mt-4 lg:mt-0 lg:max-w-[560px]">
          {phoneStart}
          <ErrorCard title="Couldn't load Activity" onRetry={retry} />
          <RecentActivities />
        </div>
        {sheet}
      </>
    );
  }

  const offline = status === 'offline';
  const c = data.connection;
  const meta = metaLine(data);
  const syncNow = () => void sync();

  let shape: Shape = 'wide';
  let body: React.ReactNode;
  let manage = true;
  let recent = true;

  if (!data.enabled) {
    shape = 'narrow';
    manage = false;
    body = (
      <Empty>
        <EmptyTitle>Activity isn&apos;t set up on this server</EmptyTitle>
        <EmptyDescription>
          Connecting Fitbit needs Google keys this server doesn&apos;t have yet. Everything else in
          Trackr works as usual.
        </EmptyDescription>
      </Empty>
    );
  } else if (c.status === 'none' && fromGoogle && (syncing || !syncTried)) {
    manage = false;
    recent = false;
    body = <FirstSync />;
  } else if (c.status === 'none') {
    shape = 'narrow';
    manage = false;
    body = <ConnectCard error={error} accessContact={data.accessContact} offline={offline} />;
  } else {
    const any = hasAnyData(data.days);
    const firstSync =
      c.status === 'active' &&
      !c.lastSyncedAt &&
      !c.lastError &&
      !offline &&
      (syncing || !syncTried);

    let top: React.ReactNode = null;
    if (error) {
      const err = CONNECT_ERRORS[error];
      top = (
        <Alert tone="bad" className="mb-3" data-error={error}>
          <CircleAlert />
          <AlertContent className="font-bold [&_p+p]:font-medium [&_p+p]:text-muted">
            <p>{err.title}</p>
            <p>{err.detail}</p>
          </AlertContent>
        </Alert>
      );
    }
    if (c.status === 'expired') {
      const upTo = c.lastSyncedAt ? syncedDay(c.lastSyncedAt, data.timeZone) : null;
      top = (
        <>
          {top}
          <Banner tone="warning" className="mb-3">
            <p>Fitbit needs reconnecting</p>
            <p>
              Google ends access every 7 days while Trackr is in testing.
              {upTo ? ` Data up to ${upTo} is kept.` : ' Your synced data is kept.'}
            </p>
          </Banner>
          <ConnectButton offline={offline} className="mb-3">
            Reconnect Fitbit
          </ConnectButton>
        </>
      );
    } else if (c.status === 'error' || c.lastError) {
      top = (
        <>
          {top}
          <Alert role="status" tone="bad" className="mb-3 items-center py-3 pr-2">
            <CircleAlert />
            <AlertContent className="font-bold [&_p+p]:font-medium [&_p+p]:text-muted">
              <p>Couldn&apos;t sync with Fitbit</p>
              <p>
                {c.lastSyncedAt
                  ? `Showing data from ${syncedLabel(c.lastSyncedAt, data.timeZone)}.`
                  : 'Nothing has synced yet.'}
              </p>
            </AlertContent>
            <AlertAction>
              <Button
                variant="ghost"
                size="sm"
                className="px-3"
                onClick={syncNow}
                loading={syncing}
                disabled={offline}
              >
                <RefreshCw />
                Retry
              </Button>
            </AlertAction>
          </Alert>
        </>
      );
    }

    if (firstSync) {
      manage = false;
      recent = false;
      body = (
        <>
          {top}
          <FirstSync />
        </>
      );
    } else if (!any) {
      shape = 'narrow';
      body = (
        <>
          {top}
          {c.status === 'expired' ? null : (
            <Empty>
              <EmptyTitle>Connected, but no Fitbit data yet</EmptyTitle>
              <EmptyDescription>
                Open the Fitbit app on your phone so your tracker syncs to Google, then come back
                here.
              </EmptyDescription>
              <EmptyContent>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={syncNow}
                  loading={syncing}
                  disabled={offline}
                >
                  <RefreshCw />
                  Sync now
                </Button>
              </EmptyContent>
            </Empty>
          )}
        </>
      );
    } else {
      body = <Filled data={data} top={top} stale={c.status === 'expired'} offline={offline} />;
    }
  }

  return (
    <>
      <FadeIn>
        {offline ? <OfflineBar /> : null}
        <Header
          meta={meta}
          manage={manage || (data.enabled && c.status !== 'none')}
          start={start}
        />
        <div
          className={cn(
            'mt-4 lg:mt-0',
            shape === 'narrow' ? 'lg:max-w-[560px]' : 'lg:max-w-[960px]',
          )}
        >
          {phoneStart}
          {body}
          {recent ? <RecentActivities /> : null}
        </div>
        {manage ? (
          <Button variant="ghost" block asChild className="mt-2 lg:hidden">
            <Link href={MANAGE_HREF}>
              <SlidersHorizontal />
              Manage Fitbit
            </Link>
          </Button>
        ) : null}
      </FadeIn>
      {sheet}
    </>
  );
}

function Filled({
  data,
  top,
  stale,
  offline,
}: {
  data: ActivityDto;
  top: React.ReactNode;
  stale: boolean;
  offline: boolean;
}) {
  // "Sleep last night" is the night that ended today: no fall back to an earlier one.
  const todayRow = data.days.find((d) => d.date === data.today) ?? null;
  return (
    <>
      {top}
      <ActivityTiles today={todayRow ?? NONE} avg7={data.avg7} units={data.units} stale={stale}>
        {data.grants.heart ? (
          <RestingTile
            value={todayRow?.restingHr ?? null}
            avg={data.avg7.restingHr}
            stale={stale}
          />
        ) : null}
        {data.grants.heart || data.grants.sleep ? (
          // Without the resting heart rate beside it, it takes the rest of its row.
          <ReadyTile
            ready={data.ready}
            date={data.today}
            stale={stale}
            className={data.grants.heart ? undefined : 'col-span-2'}
          />
        ) : null}
      </ActivityTiles>
      <SleepHeart
        className="mt-2"
        grants={data.grants}
        today={todayRow ?? NO_HEALTH}
        avg7={data.avg7}
        timeZone={data.timeZone}
        stale={stale}
        offline={offline}
      />
      <ActivityChart
        className="mt-3"
        days={data.days}
        today={data.today}
        avg7={data.avg7}
        units={data.units}
        grants={data.grants}
        timeZone={data.timeZone}
      />
    </>
  );
}

/** "Fetching your last 30 days" over blank tiles and chart: no spinner over content. */
function FirstSync() {
  return (
    <>
      <Banner tone="act" icon={<RefreshCw />}>
        <p>Fetching your last 30 days</p>
        <p>This takes a few seconds the first time.</p>
      </Banner>
      <ActivityBlocks className="mt-3" />
    </>
  );
}

/** The phone's title row and the desktop panel. */
function Header({
  meta,
  manage = false,
  start,
}: {
  meta: string;
  manage?: boolean;
  /** Start activity, on the desktop panel. */
  start: React.ReactNode;
}) {
  return (
    <>
      <ShellPanel>
        <h1 className={`${TITLE} text-2xl leading-[.9]`}>Activity</h1>
        <p className="mt-[6px] text-sm text-muted">{meta || 'Fitbit not connected'}</p>
        <p className="mt-5 text-sm text-muted">
          Steps, active minutes, calories, distance, sleep and heart from Fitbit, through Google.
          Gym days are marked.
        </p>
        {start ? <div className="mt-5">{start}</div> : null}
        {manage ? (
          <Button variant="secondary" asChild className={cn('self-start', start ? 'mt-3' : 'mt-4')}>
            <Link href={MANAGE_HREF}>
              <SlidersHorizontal />
              Manage Fitbit
            </Link>
          </Button>
        ) : null}
      </ShellPanel>
      <div className="flex items-end justify-between gap-3 px-1 lg:hidden">
        <h1 className={`${TITLE} text-2xl leading-[.86]`}>Activity</h1>
        {meta ? (
          // At phone width the line can wrap: keep "synced 18:20" (or "Fri 11 Dec") together.
          <span className="pb-[2px] text-right text-sm text-muted">
            {meta.replace(/ (?=\d|[A-Z][a-z]{2} \d)/g, '\u00a0')}
          </span>
        ) : null}
      </div>
    </>
  );
}
