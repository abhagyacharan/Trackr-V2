'use client';

import * as React from 'react';
import { BarChart } from '@/components/charts/bar-chart';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { FOCUS } from '@/components/ui/styles';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/cn';
import type { ActivityDayDto, ActivityDto, HealthGrants } from '../types';
import {
  NO_GRANTS,
  avgLabel,
  barText,
  chartDays,
  chartSummary,
  chartValue,
  metricsFor,
  xLabel,
  type ChartMetric,
  type ChartRange,
  type Units,
} from './format';
import { DayCard } from './day-card';
import { ChevronDown } from './icons';

// 3a's chart card and the chosen day under it (screen 3a .chart-card, .metric-row, .dayc): the
// metric menu (M8: Steps, Active minutes, Calories, then Sleep, Resting heart rate, HRV when
// granted; steps first; the chosen one ticked, the page dimmed and blurred behind it) with the
// range switch (7d, 30d) at the end of the row, the bars with gym days marked and the 7-day average
// dashed, and a key. Sleep is drawn in hours ("avg 6 h 58"). Today is chosen at first; a day stays
// chosen across switches while it is in range.

const RANGES: readonly { value: ChartRange; label: string }[] = [
  { value: 7, label: '7d' },
  { value: 30, label: '30d' },
];

export function ActivityChart({
  days,
  today,
  avg7,
  units,
  grants = NO_GRANTS,
  timeZone = 'UTC',
  className,
}: {
  /** 30 days, oldest first (ActivityDto.days). */
  days: readonly ActivityDayDto[];
  today: string;
  avg7: ActivityDto['avg7'];
  units: Units;
  /** Which of sleep and heart may show (their menu entries, the day card's Night line). */
  grants?: HealthGrants;
  /** The profile's time zone: bed and wake times read in it. */
  timeZone?: string;
  className?: string;
}) {
  const [picked, setMetric] = React.useState<ChartMetric>('steps');
  const metrics = metricsFor(grants);
  // A metric whose scope went away falls back to steps.
  const metric = metrics.some((m) => m.key === picked) ? picked : 'steps';
  const label = metrics.find((m) => m.key === metric)!.label;
  const [range, setRange] = React.useState<ChartRange>(7);
  const [chosen, setChosen] = React.useState<string | null>(null);

  const shown = chartDays(days, range);
  const found = chosen ? shown.findIndex((d) => d.date === chosen) : -1;
  const sel = found >= 0 ? found : shown.length - 1;
  const day = shown[sel];
  const rawAvg = avg7[metric];
  const avg = rawAvg == null ? null : metric === 'sleepMin' ? rawAvg / 60 : rawAvg;

  return (
    <div className={className}>
      <div className="rounded-md bg-surface p-3">
        <div data-slot="metric-row" className="mb-2 flex flex-wrap justify-between gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={`Metric: ${label}`}
              className={cn(
                'inline-flex min-h-tap items-center gap-2 rounded-md bg-well pr-3 pl-4 font-extrabold',
                FOCUS,
              )}
            >
              {label}
              <ChevronDown />
            </DropdownMenuTrigger>
            <DropdownMenuContent scrim>
              <DropdownMenuRadioGroup
                aria-label="Metric"
                value={metric}
                onValueChange={(v: string) => setMetric(v as ChartMetric)}
              >
                {metrics.map((m) => (
                  <DropdownMenuRadioItem key={m.key} value={m.key}>
                    {m.label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <ToggleGroup
            type="single"
            aria-label="Range"
            value={String(range)}
            onValueChange={(v: string) => v && setRange(Number(v) as ChartRange)}
          >
            {RANGES.map((r) => (
              <ToggleGroupItem
                key={r.value}
                value={String(r.value)}
                className="min-h-tap min-w-tap px-[10px]"
              >
                {r.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <BarChart
          bars={shown.map((d, i) => ({
            key: d.date,
            value: chartValue(d, metric),
            gym: d.gym,
            label: xLabel(d.date, i, shown.length),
          }))}
          selected={sel}
          onSelect={(i) => setChosen(shown[i]?.date ?? null)}
          avg={avg}
          avgLabel={rawAvg != null ? avgLabel(metric, rawAvg) : undefined}
          summary={chartSummary(metric, shown, rawAvg)}
          describe={(i) => barText(shown[i], metric, today)}
        />
        <p className="mx-1 mt-1 flex gap-4 text-xs font-semibold text-muted" aria-hidden="true">
          <span>
            <i className="mr-[6px] inline-block size-[8px] rounded-[2px] bg-ink" />
            Gym day
          </span>
          {avg != null ? (
            <span>
              <i className="mr-[6px] inline-block w-[16px] border-t-[1.5px] border-dashed border-muted align-[3px]" />
              7-day average
            </span>
          ) : null}
        </p>
      </div>
      {day ? (
        <DayCard
          day={day}
          today={today}
          units={units}
          grants={grants}
          timeZone={timeZone}
          className={cn('mt-2')}
        />
      ) : null}
    </div>
  );
}
