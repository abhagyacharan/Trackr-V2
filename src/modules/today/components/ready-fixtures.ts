// Made-up Ready DTOs for the 1a card and 1g sheet tests: the prototype's three states
// (screens 1g `filled`, `well`, `nohrv`). Test-only.
import type { ReadyDto, ReadyKey, ReadyMetric, Side } from '@/modules/insights/types';

export const TODAY = '2026-12-13';

/** The 14 dates ending on TODAY, oldest first. */
const DATES = Array.from({ length: 14 }, (_, i) =>
  new Date(Date.UTC(2026, 10, 30 + i)).toISOString().slice(0, 10),
);

export function metric(
  key: ReadyKey,
  today: number | null,
  normal: number | null,
  side: Side | null,
  history: (number | null)[] = Array.from({ length: 13 }, () => normal),
): ReadyMetric {
  const half = normal === null ? 0 : key === 'sleep' ? 45 : key === 'hrv' ? normal * 0.1 : 3;
  return {
    key,
    today,
    normal,
    band: normal === null ? null : [normal - half, normal + half],
    side,
    strip: [...history, today].map((value, i) => ({ date: DATES[i], value })),
  };
}

export const BELOW: Extract<ReadyDto, { state: 'ready' }> = {
  state: 'ready',
  word: 'below',
  basedOn: 30,
  metrics: [
    metric('sleep', 340, 430, 'worse'),
    metric('hrv', 31, 42, 'worse'),
    metric('rhr', 58, 57, 'normal'),
  ],
};

export const WELL: Extract<ReadyDto, { state: 'ready' }> = {
  state: 'ready',
  word: 'well',
  basedOn: 30,
  metrics: [
    metric('sleep', 475, 430, 'better'),
    metric('hrv', 49, 42, 'better'),
    metric('rhr', 55, 57, 'normal'),
  ],
};

export const NO_HRV: Extract<ReadyDto, { state: 'ready' }> = {
  state: 'ready',
  word: 'normal',
  basedOn: 30,
  metrics: [
    metric('sleep', 410, 430, 'normal'),
    metric('hrv', null, 42, null, [44, 40, 45, 43, 39, 46, 42, 47, 38, 41, null, 40, 44]),
    metric('rhr', 57, 57, 'normal'),
  ],
};
