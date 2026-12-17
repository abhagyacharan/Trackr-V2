'use client';

import * as React from 'react';
import { BarChart } from '@/components/charts/bar-chart';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/cn';
import type { ActivityDayDto, ActivityDayValues } from '../types';
import {
  CHART_METRICS,
  barText,
  chartDays,
  chartSummary,
  formatInt,
  xLabel,
  type ChartMetric,
  type ChartRange,
  type Units,
} from './format';
import { DayCard } from './day-card';

// 3a's chart card and the chosen day under it (screen 3a .chart-card, .dayc): metric (Steps,
// Active min, Calories; steps first) and range (7d, 30d) switches, the bars with gym days
// marked and the 7-day average dashed, and a key. Today is chosen at first; a day stays chosen
// across switches while it is in range.

const RANGES: readonly { value: ChartRange; label: string }[] = [
  { value: 7, label: '7d' },
  { value: 30, label: '30d' },
];

export function ActivityChart({
  days,
  today,
  avg7,
  units,
  className,
}: {
  /** 30 days, oldest first (ActivityDto.days). */
  days: readonly ActivityDayDto[];
  today: string;
  avg7: ActivityDayValues;
  units: Units;
  className?: string;
}) {
  const [metric, setMetric] = React.useState<ChartMetric>('steps');
  const [range, setRange] = React.useState<ChartRange>(7);
  const [chosen, setChosen] = React.useState<string | null>(null);

  const shown = chartDays(days, range);
  const found = chosen ? shown.findIndex((d) => d.date === chosen) : -1;
  const sel = found >= 0 ? found : shown.length - 1;
  const day = shown[sel];
  const avg = avg7[metric];

  return (
    <div className={className}>
      <div className="rounded-md bg-surface p-3">
        <div className="mb-2 flex flex-wrap justify-between gap-2">
          <ToggleGroup
            type="single"
            aria-label="Metric"
            value={metric}
            onValueChange={(v: string) => v && setMetric(v as ChartMetric)}
          >
            {CHART_METRICS.map((m) => (
              <ToggleGroupItem key={m.key} value={m.key} className="min-w-0 px-[10px]">
                {m.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <ToggleGroup
            type="single"
            aria-label="Range"
            value={String(range)}
            onValueChange={(v: string) => v && setRange(Number(v) as ChartRange)}
          >
            {RANGES.map((r) => (
              <ToggleGroupItem key={r.value} value={String(r.value)} className="min-w-0 px-[10px]">
                {r.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <BarChart
          bars={shown.map((d, i) => ({
            key: d.date,
            value: d[metric],
            gym: d.gym,
            label: xLabel(d.date, i, shown.length),
          }))}
          selected={sel}
          onSelect={(i) => setChosen(shown[i]?.date ?? null)}
          avg={avg}
          avgLabel={avg != null ? `avg ${formatInt(avg)}` : undefined}
          summary={chartSummary(metric, shown, avg)}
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
      {day ? <DayCard day={day} today={today} units={units} className={cn('mt-2')} /> : null}
    </div>
  );
}
