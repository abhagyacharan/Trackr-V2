'use client';

import * as React from 'react';
import Link from 'next/link';
import { notFound, useRouter } from 'next/navigation';
import { ArrowLeft } from '@/components/icons';
import { ShellPanel } from '@/components/shell/shell-panel';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { ErrorCard } from '@/components/ui/error-card';
import { FadeIn, SkeletonMark } from '@/components/ui/fade-in';
import { Skeleton } from '@/components/ui/skeleton';
import { FOCUS } from '@/components/ui/styles';
import { cn } from '@/lib/cn';
import { useOpenAfterMount } from '@/lib/use-open-after-mount';
import { nextTry } from '@/modules/lifts/next-try';
import type { Units } from '@/modules/lifts/units';
import { useToday } from '@/modules/offline/use-today';
import { useWorkout, useWorkoutSummary } from '@/modules/offline/use-workouts';
import { OfflineBar, SectionHead, useNoDataFailed } from '@/modules/progress/components/parts';
import { formatDay } from '@/modules/today/format-date';
import { setText } from '@/modules/today/summary';
import { useTodayDate } from '@/modules/today/use-today-date';
import { exerciseHeart } from '../heart-sets';
import type { LocalSummary } from '../local';
import { averageRestMs, formatTotal, howItWent, liftRows, newLifts } from '../summary';
import { ActivityMenu, type ActivitySheet } from './activity-menu';
import { DeleteSheet } from './delete-sheet';
import { EditTimesSheet } from './edit-times-sheet';
import { RenameSheet } from './rename-sheet';
import { ACTIVITY_HREF, HISTORY_HREF, showRunning } from './running-address';
import { useUnits } from './running-data';
import { SummaryHeart } from './summary-heart';
import { SummaryMuscles } from './summary-muscles';
import { fellText, lengthFact, restText, whenText } from './summary-text';

const PANEL_H =
  'min-w-0 font-display text-2xl leading-[.9] font-black uppercase [overflow-wrap:anywhere]';

/**
 * 3d Summary (spec m8-workouts §2, screen 3d): how it went with its reasons, the totals, the
 * heart rate with the sets on it, the sets per muscle, and each lift next to last time and what to
 * try next. Right after Finish and offline it is made on the phone; the server's answer replaces it
 * without a jump. The menu renames it, edits the times or deletes the activity (its sets stay).
 */
export function SummaryView({
  id,
  initialDate,
  timeZone,
}: {
  id: string;
  initialDate: string;
  timeZone: string;
}) {
  const router = useRouter();
  const read = useWorkoutSummary(id);
  const workout = useWorkout();
  const today = useTodayDate(initialDate, timeZone);
  const knownUnits = useUnits(today);
  const unitsLoading = useToday(today).status === 'loading' && knownUnits === null;
  const units = knownUnits ?? 'kg';

  // Deleted, and on the way out: it stays on screen until the next page shows.
  const [gone, setGone] = React.useState<LocalSummary | null>(null);
  const data = gone ?? read.data;
  const failed = useNoDataFailed(data !== null, read.status);

  const [sheet, setSheet] = React.useState<ActivitySheet | null>(null);
  const [opens, setOpens] = React.useState(0);
  const editOpen = useOpenAfterMount(opens, sheet === 'edit');
  const renameOpen = useOpenAfterMount(opens, sheet === 'rename');

  // Undo (or an address kept from before): it runs, so its page is 3c.
  const runs = workout.running?.id === id;
  React.useEffect(() => {
    if (runs) showRunning();
  }, [runs]);

  if (read.status === 'not_found' && !gone) notFound();
  if (runs || unitsLoading || (!data && !failed)) return <SummaryLoading />;
  if (!data) {
    return (
      <Frame title="Activity" offline={read.status === 'offline'}>
        <ErrorCard
          className="mt-2 lg:mt-0 lg:max-w-[680px]"
          title="Couldn't load this activity"
          onRetry={read.retry}
        />
      </Frame>
    );
  }

  const w = data.workout;
  const offline = read.status === 'offline';
  const open = (next: ActivitySheet) => {
    setOpens((n) => n + 1);
    setSheet(next);
  };
  const close = (o: boolean) => {
    if (!o) setSheet(null);
  };
  const remove = async () => {
    setGone(data);
    setSheet(null);
    try {
      await workout.remove(id);
      router.replace(ACTIVITY_HREF);
    } catch {
      setGone(null);
    }
  };

  const went = howItWent(data, { units });
  const wentCard = (className: string) => (
    <section
      data-card="went"
      data-tone={went.tone}
      aria-label="How it went"
      className={cn('rounded-md bg-surface p-4', className)}
    >
      <p className="mb-2 text-lg font-extrabold [overflow-wrap:anywhere]">{went.title}</p>
      <ul className="grid gap-[6px] text-sm [overflow-wrap:anywhere] text-muted">
        {went.reasons.map((reason, i) => (
          <li key={i}>
            {reason.map((part, j) =>
              part.strong ? (
                <b key={j} className="font-extrabold text-ink">
                  {part.text}
                </b>
              ) : (
                <React.Fragment key={j}>{part.text}</React.Fragment>
              ),
            )}
          </li>
        ))}
      </ul>
    </section>
  );

  const weights = w.kind === 'weights';
  const lifts = data.sets.length > 0 ? <Lifts summary={data} units={units} today={today} /> : null;
  const when = whenText(w, today, timeZone);
  const menu = <ActivityMenu times onPick={open} />;

  return (
    <>
      <FadeIn>
        <Frame
          title={w.title}
          offline={offline}
          menu={menu}
          panel={
            <>
              <p className="mt-[6px] text-sm text-muted">{when}</p>
              {wentCard('mt-5')}
            </>
          }
        >
          {read.status === 'error' && !gone ? (
            <Banner
              tone="warning"
              action={{ label: 'Retry', onClick: read.retry }}
              className="mb-[14px] lg:mb-5 lg:max-w-[680px]"
            >
              <p>Couldn&apos;t refresh this activity</p>
              <p>Showing what this device last saved.</p>
            </Banner>
          ) : null}
          <div className="lg:hidden">
            <p className="mx-1 mb-3 text-sm text-muted">{when}</p>
            {wentCard('')}
          </div>
          <div
            className={
              lifts
                ? 'xl:grid xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start xl:gap-[40px]'
                : 'lg:max-w-[680px]'
            }
          >
            <div>
              {weights ? <Totals summary={data} units={units} /> : null}
              <SummaryHeart
                summary={data}
                units={units}
                timeZone={timeZone}
                offline={offline}
                refreshing={read.refreshing}
                onRefresh={read.refresh}
              />
              {weights ? <SummaryMuscles workout={w} previous={data.previous} /> : null}
            </div>
            {lifts ? <div className="xl:[&>section>div:first-child]:mt-0">{lifts}</div> : null}
          </div>
        </Frame>
      </FadeIn>

      <RenameSheet
        key={`rename-${opens}`}
        open={renameOpen}
        onOpenChange={close}
        workout={w}
        today={today}
      />
      {w.endedAt !== null ? (
        <EditTimesSheet
          key={`edit-${opens}`}
          open={editOpen}
          onOpenChange={close}
          workout={{ ...w, endedAt: w.endedAt }}
          today={today}
          timeZone={timeZone}
          onSave={(start, end) => workout.setTimes(id, start, end)}
        />
      ) : null}
      <DeleteSheet
        open={sheet === 'delete'}
        onOpenChange={close}
        sets={w.sets}
        onDelete={() => void remove()}
      />
    </>
  );
}

/** The way back, the name and the menu: the panel on desktop, a header on the phone. */
function Frame({
  title,
  offline,
  menu,
  panel,
  children,
}: {
  title: string;
  offline: boolean;
  menu?: React.ReactNode;
  panel?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <>
      {offline ? <OfflineBar show="desktop" /> : null}
      <ShellPanel>
        <Button asChild variant="ghost" className="-mt-2 mb-3 -ml-3 self-start">
          <Link href={HISTORY_HREF}>
            <ArrowLeft />
            Activities
          </Link>
        </Button>
        <div className="flex items-center justify-between gap-2">
          <h1 className={PANEL_H}>{title}</h1>
          {menu}
        </div>
        {panel}
      </ShellPanel>
      <header className="-mx-2 flex min-h-[56px] items-center gap-1 lg:hidden">
        <Link
          href={ACTIVITY_HREF}
          aria-label="Back to Activity"
          className={cn(
            'grid size-tap shrink-0 place-items-center rounded-full text-ink transition-transform duration-fast ease-out active:scale-[.98]',
            FOCUS,
          )}
        >
          <ArrowLeft />
        </Link>
        <h1 className="min-w-0 flex-1 truncate font-display text-xl leading-[var(--leading-xl)] font-extrabold text-ink uppercase">
          {title}
        </h1>
        {menu}
      </header>
      {offline ? <OfflineBar show="phone" /> : null}
      {children}
    </>
  );
}

/**
 * Length, sets, total weight and PRs in one row. Without a PR, the lifts logged for the first time.
 */
function Totals({ summary, units }: { summary: LocalSummary; units: Units }) {
  const w = summary.workout;
  const fresh = w.prs === 0 ? newLifts(summary) : 0;
  const length = lengthFact(w.activeMs);
  const facts = [
    { value: length.value, word: length.word },
    { value: String(w.sets), word: w.sets === 1 ? 'set' : 'sets' },
    { value: formatTotal(w.totalG, units), word: `${units} in total` },
    fresh > 0
      ? { value: String(fresh), word: fresh === 1 ? 'new lift' : 'new lifts' }
      : { value: String(w.prs), word: w.prs === 1 ? 'PR' : 'PRs', pr: w.prs > 0 },
  ];
  return (
    <div
      data-testid="totals"
      className="mt-2 grid grid-cols-[repeat(4,auto)] justify-between gap-2 rounded-md bg-surface px-[14px] py-3 lg:mt-0"
    >
      {facts.map((f, i) => (
        <div key={i} className="text-xs font-bold whitespace-nowrap text-muted">
          <span
            className={cn(
              'block font-display text-num-row leading-[1.1] font-extrabold',
              f.pr ? 'text-pr' : 'text-ink',
            )}
          >
            {f.value}
          </span>{' '}
          {f.word}
        </div>
      ))}
    </div>
  );
}

/**
 * Each lift's best set next to last time's, what to try next (next-try.ts), and its heart rate when
 * there is a line for it.
 */
function Lifts({ summary, units, today }: { summary: LocalSummary; units: Units; today: string }) {
  const rest = averageRestMs(summary.sets, summary.workout.pauses);
  const heart = summary.heart.state === 'full' ? exerciseHeart(summary) : null;
  return (
    <section aria-labelledby="lifts-h">
      <SectionHead id="lifts-h" title="Lifts">
        {rest !== null ? (
          <span className="text-sm font-semibold text-muted">{restText(rest)}</span>
        ) : null}
      </SectionHead>
      <ul className="grid gap-[2px] overflow-hidden rounded-md bg-background">
        {liftRows(summary).map((r) => {
          const { kind } = r.exercise;
          const bpm = heart?.get(r.exercise.id);
          const next = nextTry(
            summary.bests?.[r.exercise.id] ?? r.exercise.bestByReps,
            kind,
            units,
          );
          return (
            <li
              key={r.exercise.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-[2px] bg-surface px-[14px] py-3"
            >
              <span className="leading-[1.2] font-bold [overflow-wrap:anywhere]">{r.name}</span>
              <span className="flex items-center justify-end gap-2">
                {r.pr ? (
                  <span className="grid size-[34px] shrink-0 place-items-center rounded-full bg-pr-fill font-display text-xs font-black tracking-[.04em] text-on-pr shadow-[inset_0_0_0_3px_var(--bore)]">
                    PR
                  </span>
                ) : null}
                <span className="font-display text-num-row leading-none font-extrabold whitespace-nowrap">
                  {setText(r.best, kind, units)}
                </span>
              </span>
              <span className={cn('text-sm text-muted', !next && 'col-span-2')}>
                {r.count} {r.count === 1 ? 'set' : 'sets'} ·{' '}
                {r.last
                  ? `last ${setText(r.last.best, kind, units)}, ${formatDay(r.last.date, 'short', today)}`
                  : 'first log'}
              </span>
              {next ? (
                <span className="self-start text-right text-sm whitespace-nowrap text-muted">
                  next, try <b className="text-ink">{setText(next, kind, units)}</b>
                </span>
              ) : null}
              {bpm ? (
                <span className="col-span-2 text-sm text-muted">
                  <span className="font-bold text-act">Up to {bpm.peak} bpm</span>,{' '}
                  {fellText(bpm.fall)}
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The summary's shape while it loads (nothing loops). */
export function SummaryLoading() {
  return (
    <>
      <SkeletonMark />
      <Frame title="Activity" offline={false}>
        <div
          role="status"
          aria-busy="true"
          aria-label="Loading summary"
          className="lg:max-w-[680px]"
        >
          <Skeleton className="h-[140px] rounded-md bg-surface" />
          <Skeleton className="mt-2 h-[64px] rounded-md bg-surface" />
          <Skeleton className="mt-[54px] h-[330px] rounded-md bg-surface" />
        </div>
      </Frame>
    </>
  );
}
