'use client';

import * as React from 'react';
import { ChevronRight, RefreshCw } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyTitle } from '@/components/ui/empty';
import { cn } from '@/lib/cn';
import { CONNECT_HREF } from '@/modules/activity/components/connect-card';
import { clockTime, formatInt } from '@/modules/activity/components/format';
import { badgeSetIds } from '@/modules/lifts/pr';
import type { Units } from '@/modules/lifts/units';
import { SectionHead } from '@/modules/progress/components/parts';
import { setText } from '@/modules/today/summary';
import { averageFall, setHeart } from '../heart-sets';
import { isCountedPr } from '../local';
import { heartParts } from '../steady-cardio';
import type { WorkoutSummary } from '../types';
import { HeartChart } from './heart-chart';
import { ChevronLeft } from './running-icons';
import { setHeartText } from './summary-text';

/**
 * 3d's heart rate: the numbers and the line with every set (`full`), only average and highest
 * (`sparse`), or why there is none yet and what to do. Blue, as every Fitbit number. Plain
 * numbers, never fitness or recovery.
 */
export function SummaryHeart({
  summary,
  units,
  timeZone,
  offline,
  refreshing,
  onRefresh,
}: {
  summary: WorkoutSummary;
  units: Units;
  timeZone: string;
  offline: boolean;
  refreshing: boolean;
  onRefresh: () => Promise<void>;
}) {
  const { state } = summary.heart;
  // It came while the page was open: the card fades in over the waiting one.
  const [first] = React.useState(state);
  const arrived = first === 'waiting' && state !== 'waiting';
  const [asked, setAsked] = React.useState(false);

  let body: React.ReactNode;
  if (state === 'full' || state === 'sparse') {
    body = <Readings summary={summary} units={units} timeZone={timeZone} />;
  } else if (state === 'waiting') {
    body = (
      <Empty>
        <EmptyTitle>Arrives after your Fitbit syncs</EmptyTitle>
        <EmptyDescription>
          Opening the Google Health app on your phone usually starts a sync.
        </EmptyDescription>
        <Button
          variant="secondary"
          size="sm"
          className="mt-3"
          disabled={offline}
          loading={refreshing}
          onClick={() => {
            setAsked(false);
            void onRefresh().then(() => setAsked(true));
          }}
        >
          <RefreshCw />
          Check now
        </Button>
        <p role="status" className={cn('text-sm text-muted', asked && !refreshing && 'mt-2')}>
          {asked && !refreshing ? 'Nothing new yet. Try again in a few minutes.' : ''}
        </p>
      </Empty>
    );
  } else if (state === 'missing') {
    body = (
      <Empty>
        <EmptyTitle>No heart rate for this time</EmptyTitle>
        <EmptyDescription>
          Nothing came from your Fitbit. It may have been off your wrist, or not connected yet.
        </EmptyDescription>
      </Empty>
    );
  } else {
    const none = state === 'none';
    const expired = state === 'expired';
    const label = none ? 'Connect Fitbit' : expired ? 'Reconnect Fitbit' : 'Allow on Google';
    body = (
      <Empty>
        <EmptyTitle>
          {none
            ? 'See your heart rate on each set'
            : expired
              ? 'Fitbit needs reconnecting'
              : "Heart rate isn't allowed yet"}
        </EmptyTitle>
        <EmptyDescription>
          {none
            ? 'Connect your Fitbit and Trackr adds it to your next activities.'
            : expired
              ? "Google ended Trackr's access. Reconnect and this activity's heart rate comes in."
              : "You left it out on Google's page. You can allow it without losing anything."}
        </EmptyDescription>
        {offline ? (
          <Button variant="act" size="sm" className="mt-3" disabled>
            {label}
          </Button>
        ) : (
          <Button variant="act" size="sm" className="mt-3" asChild>
            <a href={CONNECT_HREF}>{label}</a>
          </Button>
        )}
      </Empty>
    );
  }

  return (
    <section aria-labelledby="heart-h" data-heart={state}>
      <SectionHead id="heart-h" title="Heart rate" />
      <div key={arrived ? 'arrived' : 'first'} className={cn(arrived && 'animate-fade-in')}>
        {body}
      </div>
    </section>
  );
}

/** One number over its label; the card has as many as there are. */
function Fact({ value, unit, label }: { value: string; unit: string; label: string }) {
  return (
    <div className="min-w-0 text-xs font-bold text-muted">
      <span className="block font-display text-xl leading-[1.1] font-extrabold whitespace-nowrap text-act">
        {value}
        <small className="ml-[2px] font-body text-xs text-muted">{unit}</small>
      </span>
      {label}
    </div>
  );
}

function Readings({
  summary,
  units,
  timeZone,
}: {
  summary: WorkoutSummary;
  units: Units;
  timeZone: string;
}) {
  const { workout: w, sets, heart } = summary;
  const full = heart.state === 'full' && heart.series.some((v) => v !== null);
  const fall = full ? averageFall(heart.series, w.startedAt, sets) : null;
  const kcal = w.kind === 'weights' ? null : heart.caloriesKcal;
  return (
    <div className="rounded-md bg-surface p-4">
      <div className={cn('grid grid-cols-3 gap-2', full && 'mb-3')}>
        {heart.avg !== null ? <Fact value={String(heart.avg)} unit="bpm" label="average" /> : null}
        {heart.max !== null ? <Fact value={String(heart.max)} unit="bpm" label="highest" /> : null}
        {fall === null ? null : fall > 0 ? (
          <Fact value={String(fall)} unit="bpm" label="fell a minute after a set" />
        ) : (
          <Fact
            value={fall === 0 ? '0' : `+${-fall}`}
            unit="bpm"
            label="did not fall in the minute after a set"
          />
        )}
        {kcal !== null ? (
          <Fact value={formatInt(kcal)} unit="kcal" label="active calories" />
        ) : null}
      </div>
      {full ? (
        <Chart summary={summary} units={units} timeZone={timeZone} />
      ) : (
        <p className="mt-3 text-sm text-muted">
          {sets.length
            ? 'Your Fitbit recorded too few readings to place them on your sets.'
            : 'Your Fitbit recorded too few readings to draw them.'}
        </p>
      )}
    </div>
  );
}

/**
 * The line, and under it the chosen set with the buttons to the one before and after; then, when
 * steady cardio followed the sets, how long each part took and its average.
 */
function Chart({
  summary,
  units,
  timeZone,
}: {
  summary: WorkoutSummary;
  units: Units;
  timeZone: string;
}) {
  const { workout: w, sets, exercises, heart } = summary;
  const parts = heartParts(summary);
  const start = Date.parse(w.startedAt);
  const end = w.endedAt ?? new Date(start + heart.series.length * heart.stepS * 1000).toISOString();
  // The first PR, else the first set; a set that went (deleted, new times) falls back to that.
  const [chosenId, setChosenId] = React.useState<string | null>(null);
  // A lift's first day has nothing to beat: no red here (the log sheet marked it when logged).
  const badges = badgeSetIds(sets.filter(isCountedPr));
  const found = sets.findIndex((s) => s.id === chosenId);
  const index =
    found >= 0
      ? found
      : Math.max(
          0,
          sets.findIndex((s) => badges.has(s.id)),
        );
  const set = sets[index];
  const choose = (i: number) => {
    if (sets[i]) setChosenId(sets[i].id);
  };
  const exercise = exercises.find((e) => e.id === set?.exerciseId);

  const count = `${sets.length} ${sets.length === 1 ? 'set' : 'sets'}`;
  const length = (p: { from: number; to: number }) => Math.round((p.to - p.from) / 60_000);
  const shown = parts
    ? [
        ...(length(parts.sets) > 0 ? [{ ...parts.sets, name: 'Sets', cardio: false }] : []),
        { ...parts.cardio, name: 'Steady cardio', cardio: true },
      ]
    : [];
  const then = parts ? `, then ${length(parts.cardio)} minutes of steady cardio` : '';
  const numbers = `average ${heart.avg ?? 'unknown'}, highest ${heart.max ?? 'unknown'}`;
  return (
    <>
      <HeartChart
        series={heart.series}
        stepS={heart.stepS}
        durationMs={Date.parse(end) - start}
        from={clockTime(w.startedAt, timeZone)}
        to={clockTime(end, timeZone)}
        marks={sets.map((s) => ({
          id: s.id,
          at: Date.parse(s.loggedAt) - start,
          pr: badges.has(s.id),
        }))}
        parts={shown}
        selected={set ? index : null}
        onSelect={choose}
        summary={
          set
            ? `Heart rate over the session, ${numbers}, with ${count} marked${then}.`
            : `Heart rate during the activity, ${numbers}.`
        }
      />
      {set ? (
        <div className="mt-2 flex items-center gap-1 rounded-md bg-well">
          <StepButton label="Set before" off={index === 0} onClick={() => choose(index - 1)}>
            <ChevronLeft />
          </StepButton>
          <p
            aria-live="polite"
            data-testid="chosen-set"
            className="min-w-0 flex-1 py-2 text-center text-sm [overflow-wrap:anywhere]"
          >
            <b className="block">
              {exercise
                ? `${exercise.name}, ${setText(set, exercise.kind, units)}`
                : `Set ${index + 1}`}
              {badges.has(set.id) ? (
                <>
                  {' · '}
                  <span className="text-pr">PR</span>
                </>
              ) : null}
            </b>{' '}
            <span className="text-muted">
              {setHeartText(setHeart(heart.series, w.startedAt, set.loggedAt))}
            </span>
          </p>
          <StepButton
            label="Next set"
            off={index === sets.length - 1}
            onClick={() => choose(index + 1)}
          >
            <ChevronRight />
          </StepButton>
        </div>
      ) : null}
      {shown.length ? (
        <ul
          data-testid="heart-parts"
          className="mt-3 grid gap-[2px] border-t border-hairline pt-3 text-sm text-muted"
        >
          {shown.map((p) => (
            <li key={p.name} className="flex justify-between gap-3">
              <b className="text-ink">{p.name}</b>
              <span>
                {length(p)} min · <span className="font-bold text-act">{p.avg} bpm</span>
                {p.cardio ? '' : ' average'}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

/** At either end it stays focusable (aria-disabled), so a keyboard user does not lose their place. */
function StepButton({
  label,
  off,
  onClick,
  children,
}: {
  label: string;
  off: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      aria-disabled={off || undefined}
      onClick={off ? undefined : onClick}
    >
      {children}
    </Button>
  );
}
