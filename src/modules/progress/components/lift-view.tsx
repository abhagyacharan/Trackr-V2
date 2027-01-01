'use client';

import * as React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { LineChart, type LinePoint } from '@/components/charts/line-chart';
import { ArrowLeft, ChevronRight, Plus } from '@/components/icons';
import { ShellPanel } from '@/components/shell/shell-panel';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { ErrorCard } from '@/components/ui/error-card';
import { FadeIn, SkeletonMark } from '@/components/ui/fade-in';
import { Skeleton } from '@/components/ui/skeleton';
import { AnimatedNumber } from '@/components/ui/number';
import { FOCUS } from '@/components/ui/styles';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/cn';
import { useOpenAfterMount } from '@/lib/use-open-after-mount';
import type { ExerciseKind, Muscle, Subgroup } from '@/modules/exercises/catalog';
import {
  ExerciseFormSheet,
  type ExerciseFormValues,
} from '@/modules/exercises/components/exercise-form-sheet';
import { clockTime } from '@/modules/activity/components/format';
import { LogSheet, type LogTarget } from '@/modules/lifts/components/log-sheet';
import { badgeSetId } from '@/modules/lifts/pr';
import type { Units } from '@/modules/lifts/units';
import { useLift } from '@/modules/offline/use-progress';
import { Pencil } from '@/modules/today/components/icons';
import { formatDay } from '@/modules/today/format-date';
import { setText } from '@/modules/today/summary';
import { useTodayDate } from '@/modules/today/use-today-date';
import type { LiftDto, LiftRange } from '../types';
import {
  bestLine,
  chartSummary,
  dayMonth,
  daysCount,
  isOneDay,
  metricNumber,
  metricText,
  repsCells,
  setsCount,
  typeText,
} from './format';
import { SleepLift } from './sleep-lift';
import { StallNote } from './stall-note';
import { MAIN_LG, OfflineBar, ROW_FOCUS, SEC_H, SectionHead, useNoDataFailed } from './parts';

/** What the server page knows before the lift loads: enough for the header. */
export type LiftHeader = {
  id: string;
  name: string;
  kind: ExerciseKind;
  perDumbbell: boolean;
  muscle: Muscle | null;
  /** Unknown until the lift loads: 1e then hides the field and keeps the stored value. */
  subgroup?: Subgroup | null;
};

type Overlay = { kind: 'log' } | { kind: 'day'; date: string } | { kind: 'form' };

const RANGES: { value: LiftRange; label: string }[] = [
  { value: '3m', label: '3M' },
  { value: '1y', label: '1Y' },
  { value: 'all', label: 'All' },
];

const RANGE_WORDS: Record<LiftRange, string> = {
  '3m': '3 months',
  '1y': '1 year',
  all: 'all time',
};

/** The chart's points with their tooltip text: the day, and its best set when history has it. */
export function linePoints(lift: LiftDto, today: string): LinePoint[] {
  const bestSets = new Map<string, string>();
  for (const h of lift.history) {
    const s = h.sets.find((x) => x.id === h.bestSetId);
    if (s) bestSets.set(h.date, setText(s, lift.exercise.kind, lift.profile.units));
  }
  return lift.points.map((p) => ({
    date: p.date,
    value: metricNumber(p.value, lift.metric, lift.profile.units),
    pr: p.pr,
    label: dayMonth(p.date, today),
    detail: bestSets.get(p.date),
  }));
}

/**
 * 2b Lift (flows/02-progress.md, screen 2b): one lift's trend (best estimated 1RM per day, or
 * most reps; PR days red; 3M / 1Y / All), its best and best by reps, and its history by day
 * (20 a page, best set marked, PR chips). A history day opens 2c (the log sheet locked to that
 * day); Log opens 1b; the pencil opens 1e. Desktop: name, best and actions in the panel; chart
 * and best by reps side by side, history below. Reads through the offline client (useLift).
 */
export function LiftView({
  header,
  initialDate,
  timeZone,
}: {
  header: LiftHeader;
  initialDate: string;
  timeZone: string;
}) {
  const today = useTodayDate(initialDate, timeZone);
  const [range, setRange] = React.useState<LiftRange>('3m');
  const lift = useLift(header.id, range);

  // A new range loads its own answer: keep the last one on screen meanwhile (no flash).
  const [last, setLast] = React.useState<LiftDto | null>(lift.data);
  if (lift.data && lift.data !== last) setLast(lift.data);
  const data = lift.data ?? (lift.status === 'loading' ? last : null);
  const failed = useNoDataFailed(!!data, lift.status);

  const [overlay, setOverlay] = React.useState<Overlay | null>(null);
  const [lastOverlay, setLastOverlay] = React.useState<Overlay>({ kind: 'log' });
  const [opens, setOpens] = React.useState(0);
  const open = (next: Overlay) => {
    setLastOverlay(next);
    setOpens((n) => n + 1);
    setOverlay(next);
  };
  const close = () => setOverlay(null);
  // each opening mounts its sheet closed, then opens it, so the slide-up runs every time
  const logOpen = useOpenAfterMount(opens, overlay?.kind === 'log' || overlay?.kind === 'day');
  const formOpen = useOpenAfterMount(opens, overlay?.kind === 'form');

  if (lift.status === 'not_found') notFound();

  const ex = data?.exercise ?? header;
  const units: Units = data?.profile.units ?? 'kg';
  const loaded = !!data;

  const logTarget: LogTarget = {
    exerciseId: ex.id,
    fallback: { name: ex.name, kind: ex.kind, perDumbbell: ex.perDumbbell },
  };
  const formInitial: ExerciseFormValues = {
    id: ex.id,
    name: ex.name,
    kind: ex.kind,
    perDumbbell: ex.perDumbbell,
    muscle: ex.muscle,
    subgroup: ex.subgroup,
  };

  const phoneActions = (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Edit exercise"
        aria-haspopup="dialog"
        onClick={() => open({ kind: 'form' })}
      >
        <Pencil />
      </Button>
      <Button
        variant="secondary"
        size="sm"
        aria-label={`Log ${ex.name}`}
        aria-haspopup="dialog"
        onClick={() => open({ kind: 'log' })}
      >
        <Plus />
        Log
      </Button>
    </>
  );

  const errorState = !data && failed;

  return (
    <>
      {lift.status === 'offline' && data ? <OfflineBar show="desktop" /> : null}

      <ShellPanel>
        <Button asChild variant="ghost" className="-mt-2 -ml-3 self-start">
          <Link href="/progress">
            <ArrowLeft />
            Progress
          </Link>
        </Button>
        <p className="mt-3 text-sm text-muted">{typeText(ex, units)}</p>
        <h1 className="text-xl leading-[var(--leading-xl)] font-extrabold [overflow-wrap:anywhere]">
          {ex.name}
        </h1>
        {loaded ? (
          <>
            <Best lift={data} today={today} className="mt-6 px-0" />
            <div className="mt-6 flex flex-wrap gap-2">
              <Button
                variant="secondary"
                aria-haspopup="dialog"
                onClick={() => open({ kind: 'log' })}
              >
                <Plus />
                Log {ex.name}
              </Button>
              <Button variant="ghost" aria-haspopup="dialog" onClick={() => open({ kind: 'form' })}>
                <Pencil />
                Edit
              </Button>
            </div>
          </>
        ) : null}
      </ShellPanel>

      {/* phone header: back, the name, edit and Log; on desktop these live in the panel */}
      <header className="-mx-2 flex min-h-[56px] items-center gap-1 lg:hidden">
        <Link
          href="/progress"
          aria-label="Back to Progress"
          className={cn(
            'grid size-tap shrink-0 place-items-center rounded-full text-ink transition-transform duration-fast ease-out active:scale-[.98]',
            FOCUS,
          )}
        >
          <ArrowLeft />
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-lg leading-[var(--leading-lg)] font-extrabold text-ink">
          {ex.name}
        </h1>
        {errorState ? null : phoneActions}
      </header>
      {lift.status === 'offline' && data ? <OfflineBar show="phone" /> : null}

      {data ? (
        <FadeIn>
          <Filled
            lift={data}
            today={today}
            range={range}
            onRange={setRange}
            stale={lift.status === 'error'}
            asOf={
              lift.status === 'offline' && lift.fetchedAt
                ? clockTime(lift.fetchedAt, timeZone) || null
                : null
            }
            onRetry={lift.retry}
            loadMore={lift.loadMore}
            loadingMore={lift.loadingMore}
            onOpenDay={(date) => open({ kind: 'day', date })}
          />
        </FadeIn>
      ) : errorState ? (
        <ErrorCard
          className="mt-2 lg:mt-[88px] lg:max-w-[680px]"
          title={`Couldn't load ${ex.name}`}
          onRetry={lift.retry}
        />
      ) : (
        <LiftSkeleton />
      )}

      <LogSheet
        key={`log-${opens}`}
        open={logOpen}
        onOpenChange={(o) => (o ? undefined : close())}
        target={logTarget}
        today={today}
        mode={lastOverlay.kind === 'day' ? 'day' : 'today'}
        date={lastOverlay.kind === 'day' ? lastOverlay.date : undefined}
      />

      <ExerciseFormSheet
        key={`form-${opens}`}
        open={formOpen}
        onOpenChange={(o) => (o ? undefined : close())}
        initial={formInitial}
        ownNames={[]}
        onSaved={() => {
          lift.retry();
          close();
        }}
      />
    </>
  );
}

/** The big best number and the line under it (2b .best). */
function Best({ lift, today, className }: { lift: LiftDto; today: string; className?: string }) {
  const units = lift.profile.units;
  const unit =
    lift.metric === 'reps' ? 'reps' : `${units}${lift.exercise.perDumbbell ? ' each' : ''}`;
  const n = lift.best ? metricNumber(lift.best.value, lift.metric, units) : null;
  return (
    <div className={cn('px-1', className)} data-testid="lift-best">
      <p className="sr-only">
        {lift.best
          ? `${lift.metric === 'reps' ? 'Most reps' : 'Best estimated 1-rep max'} ${metricText(lift.best.value, lift.metric, units)}`
          : 'No best yet'}
      </p>
      <span
        aria-hidden="true"
        className="font-display text-2xl leading-[.9] font-extrabold whitespace-nowrap tabular-nums"
      >
        {n === null ? (
          '—'
        ) : (
          <AnimatedNumber
            value={n}
            locales="en-GB"
            format={{ maximumFractionDigits: 1, useGrouping: false }}
          />
        )}
        <small className="ml-1 font-body text-base font-bold text-muted">{unit}</small>
      </span>
      <p className="mt-[6px] text-sm text-muted">{bestLine(lift, today)}</p>
    </div>
  );
}

function Filled({
  lift,
  today,
  range,
  onRange,
  stale,
  asOf,
  onRetry,
  loadMore,
  loadingMore,
  onOpenDay,
}: {
  lift: LiftDto;
  today: string;
  range: LiftRange;
  onRange: (r: LiftRange) => void;
  stale: boolean;
  asOf: string | null;
  onRetry: () => void;
  loadMore: () => void;
  loadingMore: boolean;
  onOpenDay: (date: string) => void;
}) {
  const units = lift.profile.units;
  const kind = lift.exercise.kind;
  const oneDay = isOneDay(lift);
  const cells = repsCells(lift, today);
  const points = linePoints(lift, today);

  let chart: React.ReactNode;
  if (oneDay) {
    chart = (
      <div className="rounded-md bg-surface px-4 py-5" data-testid="chart-one-day">
        <p className="text-base font-bold">The chart needs two days</p>
        <p className="mt-1 text-sm text-muted">
          Log {lift.exercise.name} on another day and the line starts here. Your first day is below.
        </p>
      </div>
    );
  } else if (points.length < 2) {
    chart = (
      <div className="rounded-md bg-surface px-4 py-5" data-testid="chart-few">
        <p className="text-base font-bold">Not enough days in {RANGE_WORDS[range]}</p>
        <p className="mt-1 text-sm text-muted">
          {range === 'all'
            ? 'The chart needs two days with a set of 12 reps or fewer.'
            : 'Pick a longer range to see the line.'}
        </p>
      </div>
    );
  } else {
    chart = (
      <div className="rounded-md bg-surface px-3 pt-3 pb-2">
        <LineChart
          points={points}
          valueText={(v) =>
            lift.metric === 'reps' ? `${v} reps` : `${v.toLocaleString('en-GB')} ${units}`
          }
          summary={chartSummary(lift)}
          integer={lift.metric === 'reps'}
        />
        {points.some((p) => p.pr) ? (
          <p
            className="mx-1 mt-1 flex items-center gap-[6px] text-xs text-muted"
            aria-hidden="true"
          >
            <span className="inline-block size-[10px] rounded-full bg-pr-fill" />
            PR day
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <>
      {stale ? (
        <Banner
          tone="warning"
          action={{ label: 'Retry', onClick: onRetry }}
          className="mb-[14px] lg:mb-5 lg:max-w-[680px]"
        >
          <p>Couldn&apos;t refresh {lift.exercise.name}</p>
          <p>Showing what this device last saved.</p>
        </Banner>
      ) : null}

      <div className="lg:hidden">
        <Best lift={lift} today={today} />
      </div>

      <div className="mt-[14px] mb-[10px] flex items-center justify-end gap-4 lg:mt-0 lg:mb-6 lg:min-h-12 lg:justify-between">
        <h2 className={cn(SEC_H, MAIN_LG, 'hidden lg:block')}>Trend</h2>
        <ToggleGroup
          type="single"
          aria-label="Range"
          value={range}
          onValueChange={(v: string) => v && onRange(v as LiftRange)}
        >
          {RANGES.map((r) => (
            <ToggleGroupItem key={r.value} value={r.value}>
              {r.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <div className="lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start lg:gap-6">
        <div>
          {chart}
          {lift.insights.stall ? (
            <StallNote
              stall={lift.insights.stall}
              liftName={lift.exercise.name}
              metric={lift.metric}
              units={units}
              today={today}
              asOf={asOf}
            />
          ) : null}
          <SleepLift sleep={lift.insights.sleep} liftName={lift.exercise.name} asOf={asOf} />
        </div>
        {cells.length ? (
          <section aria-labelledby="reps-h" className="lg:-mt-5">
            <div className="mx-1 mt-5 mb-2 flex items-baseline justify-between gap-3">
              <h2 id="reps-h" className={SEC_H}>
                Best by reps
              </h2>
            </div>
            <ul className="grid grid-cols-4 gap-[2px] overflow-hidden rounded-md bg-background lg:grid-cols-3">
              {cells.map((c) => (
                <li
                  key={c.key}
                  className="bg-surface px-3 py-[10px]"
                  data-pr={c.pr ? '' : undefined}
                >
                  <span className="sr-only">{c.sr}</span>
                  <span aria-hidden="true" className="block text-xs font-bold text-muted">
                    {c.label}
                  </span>
                  <span
                    aria-hidden="true"
                    className="mt-[2px] block font-display text-num-chip leading-[1.1] font-extrabold whitespace-nowrap tabular-nums"
                  >
                    {c.value}
                  </span>
                  <span
                    aria-hidden="true"
                    className={cn('block text-xs text-muted', c.pr && 'font-bold text-pr')}
                  >
                    {c.date}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      <section aria-labelledby="history-h">
        <SectionHead title="History" id="history-h">
          {lift.nextCursor ? null : (
            <span className="text-sm font-semibold text-muted">
              {daysCount(lift.history.length)}
            </span>
          )}
        </SectionHead>
        <ul className="grid gap-[2px] overflow-hidden rounded-md bg-background">
          {lift.history.map((day) => (
            <li key={day.date} className="bg-surface" data-day={day.date}>
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => onOpenDay(day.date)}
                className={cn(
                  'block w-full bg-surface px-[14px] py-3 text-left text-ink',
                  ROW_FOCUS,
                )}
              >
                <span className="flex items-center justify-between text-sm font-bold">
                  {formatDay(day.date, 'short', today)}
                  <span className="inline-flex items-center gap-[2px] font-semibold text-muted">
                    {setsCount(day.sets.length)}
                    <ChevronRight />
                  </span>
                </span>
                <span className="mt-2 flex flex-wrap gap-[6px]">
                  {day.sets.map((s) => {
                    const pr = s.id === badgeSetId(day.sets);
                    const best = s.id === day.bestSetId;
                    return (
                      <span
                        key={s.id}
                        data-pr={pr ? '' : undefined}
                        data-best={best ? '' : undefined}
                        className={cn(
                          'inline-flex min-h-[34px] items-center rounded-sm px-[10px] font-display text-num-chip font-extrabold tabular-nums',
                          pr ? 'bg-pr-fill text-on-pr' : 'bg-well text-ink',
                          best && !pr && 'shadow-[inset_0_0_0_2px_var(--ink)]',
                        )}
                      >
                        {setText(s, kind, units)}
                        <span className="sr-only">
                          {pr && best ? ', PR, best set' : pr ? ', PR' : best ? ', best set' : ''}
                        </span>
                      </span>
                    );
                  })}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {lift.nextCursor ? (
          <Button variant="ghost" block className="mt-2" loading={loadingMore} onClick={loadMore}>
            Show more
          </Button>
        ) : null}
      </section>
    </>
  );
}

/** 2b "Loading": the best number, the chart and best by reps as static shapes. */
function LiftSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading the lift">
      <SkeletonMark />
      <div className="lg:hidden">
        <Skeleton className="m-1 h-[56px] w-[150px]" />
        <Skeleton className="mx-1 mt-[10px] h-[14px] w-[220px]" />
        <Skeleton className="mt-5 h-[230px] rounded-md bg-surface" />
        <Skeleton className="mt-5 h-[120px] rounded-md bg-surface" />
      </div>
      <div className="hidden lg:block">
        <Skeleton className="h-[320px] rounded-md bg-surface" />
      </div>
    </div>
  );
}
