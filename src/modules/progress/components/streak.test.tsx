// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { computeStreak } from '../streak';
import type { StreakDto } from '../types';
import { MAX_PLATES, StreakCard, platesFor, trainedDaysText } from './streak-card';
import { PLATE_FILLS, WeeksStrip, weekLabel } from './weeks-strip';

beforeAll(() => {
  // jsdom has no matchMedia; Motion and NumberFlow ask it for reduced motion
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    onchange: null,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => cleanup());

// Sunday 13 Dec 2026; target 4.
const TODAY = '2026-12-13';
const streakOf = (gymDates: string[], target = 4): StreakDto =>
  computeStreak({ gymDates, today: TODAY, target });

// Like the prototype's sample (_app.js WEEKS): the 7 weeks before this one met / missed in
// turn, then 3 met in a row; this week (from Mon 7 Dec) Mon, Thu and Sun trained, 3 of 4.
const week = (monday: string, n: number) =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(`${monday}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
const SAMPLE = [
  ...week('2026-10-19', 4),
  ...week('2026-11-02', 4),
  ...week('2026-11-16', 4),
  ...week('2026-11-23', 5),
  ...week('2026-11-30', 4),
];
const sample = () => streakOf([...SAMPLE, '2026-12-07', '2026-12-10', '2026-12-13']);

describe('platesFor', () => {
  it('draws one plate per finished streak week, capped, and this week filling', () => {
    expect(platesFor({ weeks: 3, target: 4, thisWeek: { ...base, done: 2 } })).toEqual({
      finished: 3,
      shown: 3,
      fill: 0.5,
    });
    expect(platesFor({ weeks: 12, target: 3, thisWeek: { ...base, done: 1 } })).toEqual({
      finished: 12,
      shown: MAX_PLATES,
      fill: 1 / 3,
    });
  });
  it('does not draw this week twice once it is met', () => {
    expect(platesFor({ weeks: 4, target: 4, thisWeek: { ...base, done: 5 } })).toEqual({
      finished: 3,
      shown: 3,
      fill: 1,
    });
  });
});
const base = { start: '2026-12-07', done: 0, days: Array(7).fill(false), todayIndex: 6 };

describe('trainedDaysText', () => {
  it('lists the days in words', () => {
    expect(trainedDaysText([true, false, false, true, false, false, true])).toBe(
      'Trained Monday, Thursday and Sunday.',
    );
    expect(trainedDaysText([false, true, false, false, false, false, false])).toBe(
      'Trained Tuesday.',
    );
    expect(trainedDaysText(Array(7).fill(false))).toBe('No gym days yet this week.');
  });
});

describe('StreakCard', () => {
  it('shows a plate per streak week, this week filling and the day dots', () => {
    const s = sample();
    expect(s.weeks).toBe(3);
    expect(s.thisWeek.done).toBe(3);
    const { container } = render(<StreakCard streak={s} />);
    expect(
      screen.getByRole('img', {
        name: 'Streak: 3 weeks. This week 3 of 4 gym days. Trained Monday, Thursday and Sunday.',
      }),
    ).toBeTruthy();
    const plates = container.querySelectorAll('[data-plate] rect:first-child');
    expect([...plates].map((p) => p.getAttribute('class'))).toEqual(PLATE_FILLS.slice(0, 3));
    // Motion writes the animated height with px (user units in the viewBox)
    const fill = container.querySelector('[data-fill]')!;
    expect(parseFloat(fill.getAttribute('height')!)).toBe(45);
    expect(parseFloat(fill.getAttribute('y')!)).toBe(17);
    expect(container.querySelectorAll('[data-day][data-on]')).toHaveLength(3);
    expect(container.querySelector('[data-today]')!.getAttribute('data-day')).toBe('6');
    expect(container.textContent).toContain('3 of 4 this week');
  });

  it('says the streak starts this week at 0, with an empty plate', () => {
    const { container } = render(<StreakCard streak={streakOf([])} />);
    expect(container.textContent).toContain('Streak starts this week');
    expect(container.textContent).toContain('0 of 4 this week');
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe(
      'No streak yet. This week 0 of 4 gym days. No gym days yet this week.',
    );
    expect(container.querySelectorAll('[data-plate]')).toHaveLength(0);
    expect(parseFloat(container.querySelector('[data-fill]')!.getAttribute('height')!)).toBe(0);
  });

  it('caps the plates and keeps the number in words', () => {
    const s: StreakDto = { ...sample(), weeks: 9, thisWeek: { ...base, done: 1 } };
    const { container } = render(<StreakCard streak={s} />);
    expect(container.querySelectorAll('[data-plate]')).toHaveLength(MAX_PLATES);
    expect(screen.getByRole('img').getAttribute('aria-label')).toContain('Streak: 9 weeks.');
  });

  it('leaves out the day dots when compact', () => {
    const { container } = render(<StreakCard streak={sample()} compact />);
    expect(container.querySelectorAll('[data-day]')).toHaveLength(0);
  });
});

describe('WeeksStrip', () => {
  it('draws met, missed and this week, with words per week', () => {
    const s = sample();
    expect(s.last8.map((w) => w.state)).toEqual([
      'met',
      'missed',
      'met',
      'missed',
      'met',
      'met',
      'met',
      'now',
    ]);
    render(<WeeksStrip streak={s} />);
    const list = screen.getByRole('list', { name: 'Last 8 weeks' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(8);
    expect(items[0].textContent).toBe('Week of 19 Oct, met19 Oct');
    expect(items[1].textContent).toContain('Week of 26 Oct, missed');
    expect(items[7].textContent).toBe('This week, 3 of 4 so farThis wk');
    // met weeks take the colours in turn; missed weeks are outlines
    const fills = items
      .filter((li) => li.dataset.state === 'met')
      .map((li) => li.querySelector('rect')!.getAttribute('class'));
    expect(fills).toEqual([...PLATE_FILLS, PLATE_FILLS[0]]);
    expect(items[1].querySelector('rect')!.getAttribute('class')).toBe('stroke-hairline');
    expect(items[7].querySelector('[data-fill]')!.getAttribute('height')).toBe('33');
  });

  it('has no fill for this week at 0', () => {
    render(<WeeksStrip streak={streakOf([])} />);
    const items = screen.getAllByRole('listitem');
    expect(items.every((li) => li.dataset.state !== 'met')).toBe(true);
    expect(items[7].querySelector('[data-fill]')).toBeNull();
  });

  it('labels weeks d MMM', () => {
    expect(weekLabel('2026-10-26')).toBe('26 Oct');
    expect(weekLabel('2027-01-04')).toBe('4 Jan');
  });
});
