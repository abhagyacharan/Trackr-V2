'use client';

import * as React from 'react';
import Link from 'next/link';
import { ShellPanel } from '@/components/shell/shell-panel';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyTitle } from '@/components/ui/empty';
import { ErrorCard } from '@/components/ui/error-card';
import { FadeIn } from '@/components/ui/fade-in';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/cn';
import { warmPages } from '@/modules/offline/register-sw';
import { useProgress, useWarmLifts } from '@/modules/offline/use-progress';
import { todayIn } from '@/modules/today/dates';
import type { ProgressDto } from '../types';
import { monthName, monthYear, recentLifts, sortLifts, type LiftSort } from './format';
import { HabitsWeek } from './habits-week';
import { LiftRow } from './lift-row';
import { MAIN_LG, OfflineBar, SEC_H, SectionHead, useNoDataFailed } from './parts';
import { ProgressSkeleton } from './progress-skeleton';
import { StreakSummary } from './streak-summary';

const TITLE = 'font-display font-black uppercase tracking-[.005em] text-ink';

/** Lifts whose 2b page the service worker keeps for offline opening after 2a shows online. */
export const WARM_LIFTS = 8;

/** Habits listed on the phone and on the desktop panel before "Show all". */
const HABITS_PHONE = 6;
const HABITS_PANEL = 3;

function todaySafe(timeZone: string): string {
  try {
    return todayIn(timeZone);
  } catch {
    return todayIn('UTC');
  }
}

/** The 2b pages to keep warm: the first lifts of the list as the server orders it (recent). */
export function warmUrls(data: Pick<ProgressDto, 'lifts'>): string[] {
  return data.lifts.slice(0, WARM_LIFTS).map((l) => `/progress/${l.id}`);
}

/**
 * 2a Progress (flows/02-progress.md, screen 2a): "am I getting stronger and am I showing up?".
 * Streak and the last 8 weeks, this month in one line, the lifts (sort Recent / PRs / A–Z, the
 * last 90 days first, then "Show all N"), and habits this week. Desktop: streak and habits in
 * the panel, lifts on the right. Reads through the offline client (useProgress): the cached copy
 * at once, then the server's.
 */
export function ProgressView() {
  const { data, status, retry } = useProgress();
  const [sort, setSort] = React.useState<LiftSort>('recent');
  const [showAll, setShowAll] = React.useState(false);
  const failed = useNoDataFailed(!!data, status);

  // Online with a fresh answer: have the worker keep the first lifts' 2b pages, and the
  // offline cache their data, so they open offline.
  const warmLifts = useWarmLifts();
  const warmed = React.useRef('');
  React.useEffect(() => {
    if (!data || status !== 'ready') return;
    const urls = warmUrls(data);
    const key = urls.join(' ');
    if (!urls.length || warmed.current === key) return;
    warmed.current = key;
    warmPages(urls);
    warmLifts(data.lifts.slice(0, WARM_LIFTS).map((l) => l.id));
  }, [data, status, warmLifts]);

  const offlineBar = status === 'offline' && data ? <OfflineBar /> : null;

  if (!data) {
    if (!failed) return <ProgressSkeleton />;
    return (
      <>
        <ShellPanel>
          <h1 className={`${TITLE} text-2xl leading-[.9]`}>Progress</h1>
        </ShellPanel>
        <h1 className={`${TITLE} px-1 text-2xl leading-[.86] lg:hidden`}>Progress</h1>
        <ErrorCard
          className="mt-4 lg:mt-[88px] lg:max-w-[680px]"
          title="Couldn't load Progress"
          onRetry={retry}
        />
      </>
    );
  }

  const today = todaySafe(data.profile.timeZone);
  const month = monthName(today);
  const units = data.profile.units;
  const empty = data.lifts.length === 0;

  const recent = recentLifts(data.lifts, data.recentCutoff);
  // nothing in the last 90 days: list them all rather than nothing
  const base = showAll || recent.length === 0 ? data.lifts : recent;
  const list = sortLifts(base, sort);
  const hidden = data.lifts.length - base.length;

  const staleBanner =
    status === 'error' ? (
      <Banner
        tone="warning"
        action={{ label: 'Retry', onClick: retry }}
        className="mt-[14px] lg:mt-0 lg:mb-5 lg:max-w-[680px]"
      >
        <p>Couldn&apos;t refresh Progress</p>
        <p>Showing what this device last saved.</p>
      </Banner>
    ) : null;

  const emptyCard = (
    <Empty variant="dashed">
      <EmptyTitle>Log your first lift</EmptyTitle>
      <EmptyDescription>
        Each lift gets a chart here after two days of logs: best set per day, PRs marked.
      </EmptyDescription>
      <EmptyContent>
        <Button asChild size="sm">
          <Link href="/today">Go to Today</Link>
        </Button>
      </EmptyContent>
    </Empty>
  );

  const sortControl = (
    <ToggleGroup
      type="single"
      aria-label="Sort lifts"
      value={sort}
      onValueChange={(v: string) => v && setSort(v as LiftSort)}
    >
      <ToggleGroupItem value="recent" className="min-w-0">
        Recent
      </ToggleGroupItem>
      <ToggleGroupItem value="prs" className="min-w-0">
        PRs
      </ToggleGroupItem>
      <ToggleGroupItem value="az" className="min-w-0">
        A–Z
      </ToggleGroupItem>
    </ToggleGroup>
  );

  return (
    <FadeIn>
      {offlineBar}

      <ShellPanel>
        <h1 className={`${TITLE} text-2xl leading-[.9]`}>Progress</h1>
        <p className="mt-[6px] text-sm text-muted">{monthYear(today)}</p>
        <StreakSummary data={data} month={month} empty={empty} className="mt-[22px]" />
        {!empty && data.habitsWeek.length ? (
          <>
            <SectionHead title="Habits this week" />
            <HabitsWeek habits={data.habitsWeek} max={HABITS_PANEL} inPanel />
          </>
        ) : null}
      </ShellPanel>

      {/* phone header and streak; on desktop they live in the panel */}
      <div className="lg:hidden">
        <div className="flex items-end justify-between gap-3 px-1">
          <h1 className={`${TITLE} text-2xl leading-[.86]`}>Progress</h1>
          <span className="pb-[2px] text-right text-sm text-muted">{month}</span>
        </div>
      </div>

      {staleBanner}

      <div className="lg:hidden">
        <StreakSummary data={data} month={month} empty={empty} className="mt-4" />
      </div>

      <section aria-labelledby="lifts-h" className="lg:max-w-[680px]">
        <div className="mx-1 mt-5 mb-2 flex items-center justify-between gap-3 lg:mx-0 lg:mt-0 lg:mb-6 lg:min-h-12 lg:gap-4">
          <h2 id="lifts-h" className={cn(SEC_H, MAIN_LG)}>
            Lifts
          </h2>
          {empty ? null : sortControl}
        </div>
        {empty ? (
          emptyCard
        ) : (
          <>
            <p className="mx-1 -mt-1 mb-2 text-xs text-muted">
              Best estimated 1-rep max · change over 4 weeks
            </p>
            <ul className="grid gap-[2px] overflow-hidden rounded-md bg-background">
              {list.map((lift) => (
                <li key={lift.id} className="bg-surface">
                  <LiftRow lift={lift} units={units} today={today} />
                </li>
              ))}
            </ul>
            {hidden > 0 ? (
              <Button
                variant="ghost"
                className="mt-2 w-full lg:w-auto"
                onClick={() => setShowAll(true)}
                aria-label={`Show all ${data.lifts.length} lifts`}
              >
                Show all {data.lifts.length}
              </Button>
            ) : null}
          </>
        )}
      </section>

      {!empty && data.habitsWeek.length ? (
        <section aria-label="Habits this week" className="lg:hidden">
          <SectionHead title="Habits this week" />
          <HabitsWeek habits={data.habitsWeek} max={HABITS_PHONE} />
        </section>
      ) : null}
    </FadeIn>
  );
}
