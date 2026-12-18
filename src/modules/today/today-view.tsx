'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CircleCheck, Plus } from '@/components/icons';
import { ShellPanel } from '@/components/shell/shell-panel';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyTitle } from '@/components/ui/empty';
import { ErrorCard } from '@/components/ui/error-card';
import { FadeIn } from '@/components/ui/fade-in';
import { OfflineNote } from '@/components/ui/offline-note';
import { cn } from '@/lib/cn';
import { useOpenAfterMount } from '@/lib/use-open-after-mount';
import type { ExerciseResult } from '@/modules/exercises/actions';
import type { Muscle, Subgroup } from '@/modules/exercises/catalog';
import { AddExerciseSheet } from '@/modules/exercises/components/add-exercise-sheet';
import type { PickEntry } from '@/modules/exercises/components/exercise-list';
import {
  ExerciseFormSheet,
  type ExerciseFormValues,
} from '@/modules/exercises/components/exercise-form-sheet';
import { LogSheet, type LogTarget } from '@/modules/lifts/components/log-sheet';
import { useHealthCatchUp, useToday } from '@/modules/offline/use-today';
import { StreakCard } from '@/modules/progress/components/streak-card';
import { streakFromWeek } from '@/modules/progress/streak';
import { DaySwitcher, SPLIT_HREF } from './components/day-switcher';
import { ExerciseRow } from './components/exercise-row';
import { ArrowRightLeft, Moon } from './components/icons';
import { AccountBanner } from './components/fitbit-banner';
import { InstallHint } from './components/install-hint';
import { noteReady, readyExpected, ReadyCard } from './components/ready-card';
import { formatDay } from './format-date';
import { HabitsArea } from './habits-area';
import {
  dayAfter,
  dayPosition,
  exerciseCount,
  rotationNextUp,
  shownDay,
  workoutRows,
  type TodayRow,
} from './summary';
import { TodaySkeleton } from './today-skeleton';
import { useTodayDate } from './use-today-date';

const DAY_H = 'font-display font-black uppercase';
const SEC_H =
  'font-display text-lg leading-[var(--leading-lg)] font-extrabold tracking-[.01em] uppercase';
/** Day names longer than this step down a size (_base.css "long day names"). */
const LONG_DAY = 7;
/** Offline with nothing on screen yet: the cache gets this long before the error card. */
const OFFLINE_GRACE_MS = 1500;

const EMPTY_FORM: ExerciseFormValues = {
  name: '',
  kind: 'weights',
  perDumbbell: false,
  muscle: null,
  subgroup: null,
};

type Overlay =
  | { kind: 'add' }
  | { kind: 'day' }
  | { kind: 'log'; target: LogTarget }
  | { kind: 'form'; initial: ExerciseFormValues };

/**
 * 1a Today (flows/01-today-log.md, screens 1a–1f): the day of the split Today shows, its
 * exercises (then anything else logged today), and the sheets: 1b log, 1c change day, 1d log
 * an exercise, 1e new exercise, 1f install hint. Everything reads and writes through the
 * offline client (useToday), so it works with no signal. The date is today in the profile's
 * time zone. `?add=1` (the island's +) opens 1d.
 */
export function TodayView({
  initialDate,
  timeZone,
  email,
  verified,
}: {
  initialDate: string;
  timeZone: string;
  email: string;
  verified: boolean;
}) {
  const date = useTodayDate(initialDate, timeZone);
  const today = useToday(date);
  const { data, status, pending, pendingIds, signedOut, fetchedAt } = today;
  // Ready waiting for last night: ask Google once on this visit (spec m7-insights §1).
  useHealthCatchUp(date, today);
  const searchParams = useSearchParams();

  // The open sheet; each opening of 1b and 1e gets a new key, so it starts fresh (mounted closed,
  // then opened: useOpenAfterMount).
  const [overlay, setOverlay] = React.useState<Overlay | null>(null);
  const [lastLog, setLastLog] = React.useState<LogTarget>({});
  const [lastForm, setLastForm] = React.useState<ExerciseFormValues>(EMPTY_FORM);
  const [opens, setOpens] = React.useState(0);
  // each opening mounts its sheet closed, then opens it, so the slide-up runs every time
  const logOpen = useOpenAfterMount(opens, overlay?.kind === 'log');
  const formOpen = useOpenAfterMount(opens, overlay?.kind === 'form');
  // 1c's popover hangs from the panel's day line, aligned with the panel (prototype)
  const changeRef = React.useRef<HTMLDivElement>(null);

  const open = React.useCallback((next: Overlay) => {
    if (next.kind === 'log') setLastLog(next.target);
    if (next.kind === 'form') setLastForm(next.initial);
    if (next.kind === 'log' || next.kind === 'form') setOpens((n) => n + 1);
    setOverlay(next);
  }, []);

  // ?add=1 (the island's + from another tab) opens 1d; closing 1d drops the param.
  const addParam = searchParams.get('add') === '1';
  const [seenAdd, setSeenAdd] = React.useState(false);
  if (addParam && !seenAdd) {
    setSeenAdd(true);
    open({ kind: 'add' });
  } else if (!addParam && seenAdd) {
    setSeenAdd(false);
  }
  const dropAddParam = () => {
    if (new URLSearchParams(window.location.search).has('add')) {
      window.history.replaceState(null, '', '/today');
    }
  };

  // On Today, the + opens 1d in place: following its link would ask the server (no signal in
  // the gym) for the page that is already here.
  React.useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a) return;
      const url = new URL(a.href, window.location.href);
      if (
        url.origin === window.location.origin &&
        url.pathname === '/today' &&
        url.searchParams.get('add') === '1'
      ) {
        e.preventDefault();
        open({ kind: 'add' });
      }
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [open]);

  // Offline with no cached copy yet: give the cache a moment before saying it failed.
  const [graceOver, setGraceOver] = React.useState(false);
  React.useEffect(() => {
    if (data || status !== 'offline') return;
    const t = setTimeout(() => setGraceOver(true), OFFLINE_GRACE_MS);
    return () => clearTimeout(t);
  }, [data, status]);

  // The loading skeleton holds the Ready card's place only for someone known to have one.
  const hasReady = data ? data.ready !== null : null;
  React.useEffect(() => {
    if (hasReady !== null) noteReady(hasReady);
  }, [hasReady]);

  const close = () => setOverlay(null);
  const units = data?.profile.units ?? 'kg';
  const short = formatDay(date, 'short');
  const long = formatDay(date, 'long');

  const offlineBar =
    status === 'offline' ? (
      <OfflineNote
        variant="bar"
        pending={pending}
        className={cn(
          // w-auto: the kit's w-full would stop the bleed short by the margins
          'sticky top-0 z-[var(--z-sticky)] -mx-4 -mt-4 mb-[14px] w-auto',
          'lg:-mx-[calc(var(--space-12)+var(--space-2))] lg:-mt-[calc(var(--space-8)+var(--space-2))] lg:mb-6 lg:justify-center',
        )}
      />
    ) : null;

  const signedOutBanner = signedOut ? (
    <Banner
      tone="warning"
      action={{ label: 'Sign in', href: '/signin?next=%2Ftoday' }}
      className="mt-[14px] lg:mt-0 lg:mb-5 lg:max-w-[680px]"
    >
      <p>You&apos;re signed out</p>
      <p>Sign in again to sync. Your sets are kept on this phone.</p>
    </Banner>
  ) : null;

  // Cached Today on screen but the refresh failed (5xx, 429): say so, with Retry.
  const staleBanner =
    data && status === 'error' && !signedOut ? (
      <Banner
        tone="warning"
        action={{ label: 'Retry', onClick: today.retry }}
        className="mt-[14px] lg:mt-0 lg:mb-5 lg:max-w-[680px]"
      >
        <p>Couldn&apos;t refresh Today</p>
        <p>Showing what this device last saved. Sets you log are kept and sync when it works.</p>
      </Banner>
    ) : null;

  // ---- no data yet: loading, or the error card -----------------------------------------------
  if (!data) {
    const failed = status === 'error' || (status === 'offline' && graceOver);
    if (!failed) {
      return (
        <>
          {offlineBar}
          <TodaySkeleton ready={readyExpected()} />
        </>
      );
    }
    return (
      <>
        {offlineBar}
        <ShellPanel>
          <p className="text-sm text-muted">{long}</p>
          <h1 className={`${DAY_H} text-3xl leading-[.86]`}>Today</h1>
        </ShellPanel>
        <div className="flex flex-wrap items-end gap-[10px] px-1 lg:hidden">
          <h1 className={`${DAY_H} min-w-0 text-2xl leading-[.86] tracking-[.005em]`}>Today</h1>
          <p className="pb-[2px] text-sm leading-[1.25] text-muted">
            <br />
            {short}
          </p>
        </div>
        {signedOutBanner}
        {signedOut ? null : (
          <ErrorCard
            className="mt-4 lg:mt-[88px] lg:max-w-[680px]"
            title="Couldn't load Today"
            onRetry={today.retry}
          />
        )}
      </>
    );
  }

  // ---- filled -------------------------------------------------------------------------------
  const shown = shownDay(data);
  const rest = !!shown?.day.isRest;
  const rows = workoutRows(data);
  const trained = data.trainedToday;
  const dayName = shown?.day.name ?? 'Today';
  const position = shown ? dayPosition(shown.index, shown.total) : null;
  const isLong = dayName.length > LONG_DAY;
  const trainAnyway = rest
    ? (data.splitDays.find((d) => d.id === data.nextUp.trainAnyway) ?? null)
    : null;
  const after = shown && !rest ? dayAfter(data) : null;
  const streak = streakFromWeek(data.week, data.profile.daysPerWeek, data.date);
  const readyCard = (className: string) => (
    <ReadyCard
      ready={data.ready}
      date={date}
      offline={status === 'offline'}
      fetchedAt={fetchedAt}
      timeZone={data.profile.timeZone}
      className={className}
    />
  );
  const habitsArea = <HabitsArea habits={data.habits} pending={pending} onTick={today.tickHabit} />;

  const changeAction = (desktop: boolean) =>
    trained ? (
      <Badge variant="outline" className={desktop ? undefined : 'ml-auto'}>
        <CircleCheck />
        Trained today
      </Badge>
    ) : (
      <Button
        variant="secondary"
        size="sm"
        className={cn('px-[14px]', !desktop && 'ml-auto')}
        aria-haspopup="dialog"
        onClick={() => open({ kind: 'day' })}
      >
        <ArrowRightLeft />
        {desktop ? 'Change day' : 'Change'}
      </Button>
    );

  const rowList = (list: TodayRow[]) => (
    <div role="list" className="grid gap-[2px] overflow-hidden rounded-md bg-background">
      {list.map((row) => (
        <div role="listitem" key={row.exercise.id} className="bg-surface">
          <ExerciseRow
            row={row}
            units={units}
            today={date}
            pending={row.sets.some((s) => pendingIds.has(s.id))}
            onOpen={() => open({ kind: 'log', target: { exerciseId: row.exercise.id } })}
          />
        </div>
      ))}
    </div>
  );

  const phoneWorkoutHead = (n: number) => (
    <div className="mx-1 mt-5 mb-2 flex items-baseline justify-between gap-3 lg:hidden">
      <h2 className={SEC_H}>Workout</h2>
      <span className="text-sm font-semibold text-muted">{exerciseCount(n)}</span>
    </div>
  );
  const logged = rows.length ? (
    <>
      {phoneWorkoutHead(rows.length)}
      <div className="lg:mt-6">{rowList(rows)}</div>
    </>
  ) : null;

  let workout: React.ReactNode;
  if (!shown) {
    workout = (
      <>
        <Empty className="mt-5 lg:mt-0">
          <EmptyTitle>Set up your split</EmptyTitle>
          <EmptyDescription>
            Add the days you train, in order. Trackr shows the next one here and waits when you skip
            a day.
          </EmptyDescription>
          <EmptyContent>
            <Button asChild size="sm">
              <Link href={SPLIT_HREF}>Set up split</Link>
            </Button>
          </EmptyContent>
          <p className="mt-3 text-sm text-muted">
            <span className="lg:hidden">Or tap + to log any exercise now.</span>
            <span className="hidden lg:inline">Or log any exercise now.</span>
          </p>
        </Empty>
        {logged}
      </>
    );
  } else if (rest) {
    workout = (
      <>
        <div className="mt-5 rounded-md bg-surface p-4 lg:mt-0">
          <div className="flex items-center gap-3">
            <Moon />
            <p className="text-base font-bold">Rest day</p>
          </div>
          <p className="mt-1 text-sm text-muted">
            It counts once today passes without training.
            {trainAnyway ? ` Feel like lifting? ${trainAnyway.name} is next.` : ''}
          </p>
          {trainAnyway ? (
            <Button
              variant="secondary"
              className="mt-4"
              onClick={() => today.chooseDay(trainAnyway.id)}
            >
              <ArrowRightLeft />
              Train anyway: {trainAnyway.name}
            </Button>
          ) : null}
        </div>
        {logged}
      </>
    );
  } else if (rows.length === 0) {
    workout = (
      <>
        {phoneWorkoutHead(0)}
        <Empty variant="dashed">
          <EmptyTitle>{dayName} has no exercises yet</EmptyTitle>
          <EmptyDescription>
            Add the lifts you do on {dayName} days, or tap + to log any exercise.
          </EmptyDescription>
          <EmptyContent>
            <Button asChild variant="secondary" size="sm">
              <Link href={SPLIT_HREF}>
                <Plus />
                Add exercises to {dayName}
              </Link>
            </Button>
          </EmptyContent>
        </Empty>
      </>
    );
  } else {
    workout = (
      <>
        {phoneWorkoutHead(rows.length)}
        {rowList(rows)}
      </>
    );
  }

  return (
    <FadeIn>
      {offlineBar}

      <ShellPanel>
        <p className="text-sm text-muted">{long}</p>
        <h1
          className={cn(
            DAY_H,
            isLong ? 'text-2xl leading-[.9]' : 'text-3xl leading-[.86]',
            '[overflow-wrap:anywhere]',
          )}
        >
          {dayName}
        </h1>
        {position ? (
          <div ref={changeRef} className="mt-3 flex items-center gap-3">
            <span className="font-bold text-muted">{position}</span>
            {changeAction(true)}
          </div>
        ) : null}
        <StreakCard streak={streak} className="mt-[22px]" />
        {habitsArea}
      </ShellPanel>

      {/* phone header; on desktop the date and the day live in the panel */}
      <div className="flex flex-wrap items-end gap-[10px] px-1 lg:hidden">
        <h1
          className={cn(
            DAY_H,
            'min-w-0 text-2xl leading-[.86] tracking-[.005em] break-words',
            isLong && 'basis-full',
          )}
        >
          {dayName}
        </h1>
        <p className="pb-[2px] text-sm leading-[1.25] text-muted">
          <b className="text-ink">{position ?? 'No split yet'}</b>
          <br />
          {short}
        </p>
        {position ? changeAction(false) : null}
      </div>

      {signedOutBanner}
      {staleBanner}
      <AccountBanner
        fitbitReconnect={data.banners.fitbitReconnect}
        verified={verified}
        signedOut={signedOut}
        email={email}
        className="mt-[14px] lg:mt-0 lg:mb-5 lg:max-w-[680px]"
      />

      <div className="lg:hidden">
        <StreakCard streak={streak} className="mt-[14px]" />
        {readyCard('mt-2')}
        {habitsArea}
      </div>

      <div className="mb-6 hidden min-h-12 max-w-[1060px] items-center justify-between gap-4 lg:flex">
        <h2 className={`${DAY_H} text-head-desk leading-none`}>{rest ? 'Rest day' : 'Workout'}</h2>
        <Button onClick={() => open({ kind: 'add' })}>
          <Plus />
          Log an exercise
        </Button>
      </div>
      <div className="lg:grid lg:grid-cols-[minmax(0,680px)_340px] lg:items-start lg:gap-[40px]">
        <div>{workout}</div>
        <div className="hidden lg:block">
          {after ? (
            <div className="rounded-md bg-surface p-4">
              <p className="text-sm text-muted">Next up after today</p>
              <p className="font-display text-xl font-extrabold">{after.name}</p>
              <p className="text-xs text-muted">Skip a day and it waits for you.</p>
            </div>
          ) : null}
          {readyCard(after ? 'mt-2' : '')}
        </div>
      </div>

      <DaySwitcher
        open={overlay?.kind === 'day'}
        onOpenChange={(o) => (o ? undefined : close())}
        anchorRef={changeRef}
        days={data.splitDays}
        shownId={shown?.day.id ?? null}
        nextUpId={rotationNextUp(data)}
        today={date}
        onPick={(id) => {
          today.chooseDay(id);
          close();
        }}
      />

      <AddExerciseSheet
        open={overlay?.kind === 'add'}
        onOpenChange={(o) => {
          if (o) return;
          close();
          dropAddParam();
        }}
        data={data}
        loading={status === 'loading'}
        today={date}
        onPick={(entry: PickEntry) => {
          dropAddParam();
          open({
            kind: 'log',
            target: entry.exerciseId
              ? { exerciseId: entry.exerciseId }
              : { catalogKey: entry.catalogKey! },
          });
        }}
        onCreate={(name: string, muscle: Muscle | null, subgroup: Subgroup | null) => {
          dropAddParam();
          open({ kind: 'form', initial: { ...EMPTY_FORM, name, muscle, subgroup } });
        }}
      />

      <LogSheet
        key={`log-${opens}`}
        open={logOpen}
        onOpenChange={(o) => (o ? undefined : close())}
        target={lastLog}
        today={date}
      />

      <ExerciseFormSheet
        key={`form-${opens}`}
        open={formOpen}
        onOpenChange={(o) => (o ? undefined : close())}
        initial={lastForm}
        ownNames={data.exercises.map((e) => e.name)}
        onSaved={(ex: ExerciseResult, created: boolean) => {
          // Today's data lists the new exercise after the next load.
          today.retry();
          if (created) {
            open({
              kind: 'log',
              target: {
                exerciseId: ex.id,
                fallback: { name: ex.name, kind: ex.kind, perDumbbell: ex.perDumbbell },
              },
            });
          } else close();
        }}
      />

      <InstallHint enabled={data.splitDays.length > 0} />
    </FadeIn>
  );
}
