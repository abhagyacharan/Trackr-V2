'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from '@/components/icons';
import { ShellPanel } from '@/components/shell/shell-panel';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyTitle } from '@/components/ui/empty';
import { ErrorCard } from '@/components/ui/error-card';
import { FadeIn, SkeletonMark } from '@/components/ui/fade-in';
import { OfflineNote } from '@/components/ui/offline-note';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/sonner';
import { FOCUS } from '@/components/ui/styles';
import { cn } from '@/lib/cn';
import { useOpenAfterMount } from '@/lib/use-open-after-mount';
import { clockTime } from '@/modules/activity/components/format';
import type { Units } from '@/modules/lifts/units';
import { useToday } from '@/modules/offline/use-today';
import { useWorkout } from '@/modules/offline/use-workouts';
import { useNoDataFailed } from '@/modules/progress/components/parts';
import { ExerciseRow } from '@/modules/today/components/exercise-row';
import { setText } from '@/modules/today/summary';
import { useTodayDate } from '@/modules/today/use-today-date';
import { activeMs, formatClock, isPaused, restMs } from '../clock';
import { formatTotal } from '../summary';
import type { WorkoutDto } from '../types';
import { ActivityMenu, type ActivitySheet } from './activity-menu';
import { DeleteSheet } from './delete-sheet';
import { FinishSheet } from './finish-sheet';
import { ACTIVITY_HREF, showSummary } from './running-address';
import { BigClock, ClockText } from './running-clock';
import { useTraining, useUnits, type Training } from './running-data';
import { RenameSheet } from './rename-sheet';
import { Pause, Play, Stop } from './running-icons';
import { useLogging } from './running-log';
import { StillGoing } from './running-still-going';

const PANEL_H =
  'min-w-0 font-display text-2xl leading-[.9] font-black uppercase [overflow-wrap:anywhere]';
const PHONE_H =
  'min-w-0 flex-1 truncate font-display text-xl leading-[var(--leading-xl)] font-extrabold text-ink uppercase';

/**
 * 3c While training (spec m8-workouts §1, screen 3c): the running activity's clocks, pause,
 * finish, rename and delete; for weight training also the day's lifts with the existing log sheet. The
 * clocks are worked out from saved times (running-clock.tsx), so closing Trackr never loses them.
 * Everything goes through the offline client; Finish asks first, then shows the summary in place, with Undo.
 */
export function RunningView({ initialDate, timeZone }: { initialDate: string; timeZone: string }) {
  const router = useRouter();
  const workout = useWorkout();
  const today = useTodayDate(initialDate, timeZone);
  const day = useToday(today);
  const units = useUnits(today);
  // Finished or deleted, and on the way out: what was there stays until the next page shows,
  // instead of a flash of "nothing is running".
  const [leaving, setLeaving] = React.useState<{ w: WorkoutDto; title: string } | null>(null);
  const w = leaving?.w ?? workout.running;
  const title = leaving?.title ?? workout.title ?? '';
  // A cached day (any) says what the server had; before one is read, nothing is known.
  const known = workout.running !== null || units !== null;
  const failed = useNoDataFailed(known, workout.status);

  if (!w) {
    if (!known && !failed) return <RunningSkeleton />;
    return (
      <NotRunning offline={workout.status === 'offline'}>
        {failed ? (
          <ErrorCard title="Couldn't load your activity" onRetry={day.retry} />
        ) : (
          <Empty className="lg:max-w-[680px]">
            <EmptyTitle>Nothing is running</EmptyTitle>
            <EmptyDescription>
              Start an activity and its time, your lifts and Finish show here.
            </EmptyDescription>
            <EmptyContent>
              <Button asChild size="sm">
                <Link href={ACTIVITY_HREF}>Go to Activity</Link>
              </Button>
            </EmptyContent>
          </Empty>
        )}
      </NotRunning>
    );
  }

  const finish = async (at?: string) => {
    if (leaving) return;
    setLeaving({ w, title });
    try {
      const id = await workout.finish(at);
      toast(`${title} finished`, {
        action: { label: 'Undo', onClick: () => void workout.undoFinish(id) },
      });
      showSummary(id);
    } catch {
      setLeaving(null); // it ended or went meanwhile: the page says what is true
    }
  };
  const remove = async () => {
    if (leaving) return;
    setLeaving({ w, title });
    try {
      await workout.remove(w.id);
      router.replace(ACTIVITY_HREF);
    } catch {
      setLeaving(null);
    }
  };

  return (
    <FadeIn>
      <Running
        workout={w}
        title={title}
        today={today}
        timeZone={timeZone}
        units={units ?? 'kg'}
        day={day}
        offline={workout.status === 'offline'}
        leaving={leaving !== null}
        lastSetAt={workout.lastSetAt}
        endAt={workout.endAt}
        keptAt={workout.keptAt}
        notes={
          day.signedOut ? (
            <Banner
              tone="warning"
              action={{ label: 'Sign in', href: '/signin?next=%2Factivity%2Fnow' }}
              className="mb-[14px] lg:mb-5 lg:max-w-[680px]"
            >
              <p>You&apos;re signed out</p>
              <p>Sign in again to sync. This activity and its sets are kept on this phone.</p>
            </Banner>
          ) : null
        }
        onPause={() => void workout.pause().catch(() => undefined)}
        onResume={() => void workout.resume().catch(() => undefined)}
        onKeep={workout.keepGoing}
        onFinish={(at) => void finish(at)}
        onDelete={() => void remove()}
      />
    </FadeIn>
  );
}

function Running({
  workout: w,
  title,
  today,
  timeZone,
  units,
  day,
  offline,
  leaving,
  lastSetAt,
  endAt,
  keptAt,
  notes,
  onPause,
  onResume,
  onKeep,
  onFinish,
  onDelete,
}: {
  workout: WorkoutDto;
  title: string;
  today: string;
  timeZone: string;
  units: Units;
  day: ReturnType<typeof useToday>;
  offline: boolean;
  leaving: boolean;
  lastSetAt: string | null;
  endAt: string | null;
  keptAt: string | null;
  notes: React.ReactNode;
  onPause: () => void;
  onResume: () => void;
  onKeep: () => void;
  onFinish: (at?: string) => void;
  onDelete: () => void;
}) {
  const training = useTraining(w, today);
  const logging = useLogging(today);
  const [sheet, setSheet] = React.useState<ActivitySheet | null>(null);
  const [opens, setOpens] = React.useState(0);
  const renameOpen = useOpenAfterMount(opens, sheet === 'rename');
  const close = (o: boolean) => {
    if (!o) setSheet(null);
  };
  const [finishing, setFinishing] = React.useState(false);
  const lifts = w.kind === 'weights';
  const paused = isPaused(w);
  const clock = { workout: w, training, lastSetAt, units, timeZone };

  const menu = (
    <ActivityMenu
      disabled={leaving}
      onPick={(next) => {
        setOpens((n) => n + 1);
        setSheet(next);
      }}
    />
  );
  const buttons = (panel: boolean) => {
    const tone = panel && 'light:bg-surface';
    return (
      <>
        {lifts ? (
          <Button
            size="pill"
            block
            aria-haspopup="dialog"
            disabled={leaving || (!training.day && !training.last)}
            onClick={() =>
              logging.log(training.last?.set.exerciseId ?? training.rows[0]?.exercise.id ?? null)
            }
          >
            {lastSetAt ? 'Log next set' : 'Log first set'}
          </Button>
        ) : null}
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="secondary"
            disabled={leaving}
            className={cn(tone)}
            onClick={paused ? onResume : onPause}
          >
            {paused ? <Play /> : <Pause />}
            {paused ? 'Resume' : 'Pause'}
          </Button>
          <Button
            variant={lifts ? 'secondary' : 'primary'}
            aria-haspopup="dialog"
            disabled={leaving}
            className={cn(lifts && tone)}
            onClick={() => setFinishing(true)}
          >
            <Stop size={16} />
            Finish
          </Button>
        </div>
      </>
    );
  };

  return (
    <>
      {offline ? <OfflineLine sets={day.pendingIds.size} show="desktop" /> : null}

      <ShellPanel>
        <div className="flex items-center justify-between gap-2">
          <h1 className={PANEL_H}>{title}</h1>
          {menu}
        </div>
        <Clocks {...clock} panel />
        {lifts ? <Facts {...clock} panel /> : null}
        <div className="grid gap-2">{buttons(true)}</div>
      </ShellPanel>

      <PhoneHeader title={title} back="Back, keeps running">
        {menu}
      </PhoneHeader>
      {offline ? <OfflineLine sets={day.pendingIds.size} show="phone" /> : null}
      {notes}

      <div className="lg:hidden">
        <Clocks {...clock} />
        {lifts ? <Facts {...clock} /> : null}
      </div>

      {lifts ? (
        <>
          <h2 className="mb-6 hidden min-h-12 items-center font-display text-head-desk leading-none font-black uppercase lg:flex">
            Workout
          </h2>
          <Lifts training={training} units={units} day={day} onOpen={(id) => logging.log(id)} />
        </>
      ) : (
        <Empty className="hidden max-w-[680px] lg:grid">
          <EmptyTitle>{title} is being timed</EmptyTitle>
          <EmptyDescription>
            Finish when you are done. Heart rate arrives after your Fitbit syncs.
          </EmptyDescription>
        </Empty>
      )}

      {/* phone: the lifts scroll on under the buttons and fade out into the page (no blur) */}
      {lifts ? <div aria-hidden="true" className="h-16 lg:hidden" /> : null}
      <div
        data-footbar=""
        className={cn(
          'fixed inset-x-0 bottom-0 z-[var(--z-sticky)] grid gap-2 px-4 pt-3 lg:hidden',
          'pb-[max(calc(var(--space-6)+var(--space-1)),env(safe-area-inset-bottom))]',
          'before:pointer-events-none before:absolute before:inset-x-0 before:-top-[40px] before:bottom-0 before:-z-1',
          'before:bg-[linear-gradient(transparent,var(--background)_52px)]',
        )}
      >
        {buttons(false)}
      </div>

      {logging.sheets}
      <DeleteSheet
        running
        open={sheet === 'delete' && !leaving}
        onOpenChange={close}
        sets={training.sets}
        onDelete={onDelete}
      />
      <RenameSheet
        key={opens}
        open={renameOpen && !leaving}
        onOpenChange={close}
        workout={{ id: w.id, kind: w.kind, date: w.date, title }}
        today={today}
      />
      <FinishSheet
        open={finishing && !leaving}
        onOpenChange={setFinishing}
        workout={w}
        title={title}
        sets={training.sets}
        onFinish={() => onFinish()}
      />
      <StillGoing
        workout={w}
        title={title}
        lastSetAt={lastSetAt}
        endAt={endAt}
        keptAt={keptAt}
        timeZone={timeZone}
        quiet={leaving || sheet !== null || finishing || logging.isOpen}
        onEnd={onFinish}
        onKeep={onKeep}
      />
    </>
  );
}

type ClockProps = {
  workout: WorkoutDto;
  training: Training;
  lastSetAt: string | null;
  units: Units;
  timeZone: string;
  panel?: boolean;
};

/**
 * The big number and its line: since the last set for weights, else the time so far (before the
 * first set, while paused, and for every other activity).
 */
function Clocks({ workout: w, training, lastSetAt, units, timeZone, panel }: ClockProps) {
  const lifts = w.kind === 'weights';
  const paused = isPaused(w);
  const resting = lifts && lastSetAt !== null && !paused;
  const { last } = training;
  const lastText = last?.exercise
    ? ` · ${last.exercise.name} ${setText(last.set, last.exercise.kind, units)}`
    : '';
  return (
    <div
      className={cn(
        panel
          ? 'pt-5 pb-3 text-left'
          : lifts
            ? 'pt-2 pb-3 text-center'
            : 'pt-[calc(var(--space-16)*2.5)] text-center',
      )}
    >
      <BigClock
        label={resting ? 'Since your last set' : 'Time'}
        read={(now) => formatClock(resting ? restMs(lastSetAt, now) : activeMs(w, now))}
      />
      <p className="mt-1 text-sm font-semibold [overflow-wrap:anywhere] text-muted [&_b]:text-ink">
        {paused ? (
          <>
            <b>Paused</b> · the clock waits
          </>
        ) : resting ? (
          <>
            <b>since your last set</b>
            {lastText}
          </>
        ) : lifts ? (
          'Your rest clock starts with the first set'
        ) : (
          `started ${clockTime(w.startedAt, timeZone)}`
        )}
      </p>
    </div>
  );
}

/** Time, sets and total weight so far. */
function Facts({ workout: w, training, units, panel }: ClockProps) {
  const cell = 'min-w-0 text-xs font-bold text-muted';
  const num =
    'block font-display text-num-row leading-[1.1] font-extrabold whitespace-nowrap text-ink';
  return (
    <div
      className={cn(
        'grid grid-cols-3 rounded-md px-2 py-3 text-center',
        panel ? 'my-4 bg-well light:bg-surface' : 'mb-3 bg-surface',
      )}
    >
      <div className={cell}>
        <span className={num}>
          <ClockText label="Time" read={(now) => formatClock(activeMs(w, now))} />
        </span>
        time
      </div>
      <div className={cell}>
        <span className={num}>{training.sets}</span>
        {training.sets === 1 ? 'set' : 'sets'}
      </div>
      <div className={cell}>
        <span className={num}>{formatTotal(training.totalG, units)}</span>
        {units} in total
      </div>
    </div>
  );
}

/** The day's lifts as on 1a; a row opens 1b. */
function Lifts({
  training,
  units,
  day,
  onOpen,
}: {
  training: Training;
  units: Units;
  day: ReturnType<typeof useToday>;
  onOpen: (exerciseId: string) => void;
}) {
  const failed = useNoDataFailed(training.day !== null, day.status);
  if (!training.day) {
    return failed ? (
      <ErrorCard
        className="lg:max-w-[680px]"
        title="Couldn't load your lifts"
        message="The clock goes on. Check your connection, then try again."
        onRetry={day.retry}
      />
    ) : (
      <ListSkeleton />
    );
  }
  if (training.rows.length === 0) {
    return (
      <Empty variant="dashed" className="lg:max-w-[680px]">
        <EmptyTitle>No lifts planned for today</EmptyTitle>
        <EmptyDescription>Log first set lets you pick any exercise.</EmptyDescription>
      </Empty>
    );
  }
  return (
    <div
      role="list"
      aria-label="Lifts"
      className="grid gap-[2px] overflow-hidden rounded-md bg-background lg:max-w-[680px]"
    >
      {training.rows.map((row) => (
        <div role="listitem" key={row.exercise.id} className="bg-surface">
          <ExerciseRow
            row={row}
            units={units}
            today={training.day!.date}
            pending={row.sets.some((s) => day.pendingIds.has(s.id))}
            onOpen={() => onOpen(row.exercise.id)}
          />
        </div>
      ))}
    </div>
  );
}

/** The phone's header: back, the name, one action. On desktop these live in the panel. */
function PhoneHeader({
  title,
  back,
  children,
}: {
  title: string;
  back: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="-mx-2 flex min-h-[56px] items-center gap-1 lg:hidden">
      <Link
        href={ACTIVITY_HREF}
        aria-label={back}
        className={cn(
          'grid size-tap shrink-0 place-items-center rounded-full text-ink transition-transform duration-fast ease-out active:scale-[.98]',
          FOCUS,
        )}
      >
        <ArrowLeft />
      </Link>
      <h1 className={PHONE_H}>{title}</h1>
      {children}
    </header>
  );
}

/** "Offline · 6 sets waiting to sync", under the phone's header or atop desktop (as 2b's). */
function OfflineLine({ sets, show }: { sets: number; show: 'phone' | 'desktop' }) {
  return (
    <OfflineNote
      variant="bar"
      pending={sets}
      className={cn(
        'sticky top-0 z-[var(--z-sticky)] -mx-4 mb-[14px] w-auto',
        show === 'phone'
          ? 'lg:hidden'
          : 'hidden lg:-mx-[calc(var(--space-12)+var(--space-2))] lg:-mt-[calc(var(--space-8)+var(--space-2))] lg:mb-6 lg:flex lg:justify-center',
      )}
    />
  );
}

/** The frame with no activity in it: said plainly, never a blank page. */
function NotRunning({ offline, children }: { offline: boolean; children: React.ReactNode }) {
  return (
    <>
      {offline ? <OfflineLine sets={0} show="desktop" /> : null}
      <ShellPanel>
        <h1 className={PANEL_H}>Training</h1>
      </ShellPanel>
      <PhoneHeader title="Training" back="Back to Activity" />
      {offline ? <OfflineLine sets={0} show="phone" /> : null}
      {children}
    </>
  );
}

function ListSkeleton() {
  return (
    <div aria-hidden="true" className="grid gap-[2px] lg:max-w-[680px]">
      {[0, 1, 2, 3].map((i) => (
        <Skeleton
          key={i}
          className="h-row rounded-none bg-surface first:rounded-t-md last:rounded-b-md"
        />
      ))}
    </div>
  );
}

/** Not known yet what runs: the shape of the page (nothing loops). */
export function RunningSkeleton() {
  return (
    <>
      <SkeletonMark />
      <ShellPanel>
        <Skeleton className="h-[56px] w-[180px]" />
        <Skeleton className="mt-5 h-[96px] w-[220px]" />
      </ShellPanel>
      <div role="status" aria-busy="true" aria-label="Loading your activity">
        <div className="lg:hidden">
          <Skeleton className="mt-2 h-[32px] w-[120px]" />
          <Skeleton className="mx-auto mt-6 h-[96px] w-[220px]" />
          <Skeleton className="mt-8 mb-3 h-[72px] rounded-md bg-surface" />
        </div>
        <ListSkeleton />
      </div>
    </>
  );
}
