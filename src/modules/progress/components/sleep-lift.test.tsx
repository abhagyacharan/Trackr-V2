// @vitest-environment jsdom
// 2b "Sleep and this lift" (spec m7-insights §3): the percent wording, one decimal when not
// whole, and the not-enough-data wording on both sides of 12 days.
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { SleepLiftDto } from '@/modules/insights/types';
import { againstTrend, pctText, SleepLift } from './sleep-lift';

afterEach(() => cleanup());

const MINUS = '\u2212';

describe('pctText and againstTrend', () => {
  it('whole numbers without a decimal', () => {
    expect(pctText(4)).toBe('+4 %');
    expect(pctText(-1)).toBe(`${MINUS}1 %`);
    expect(pctText(0)).toBe('0 %');
    expect(againstTrend(4)).toBe('4 % above trend');
    expect(againstTrend(-1, true)).toBe('1 % below');
    expect(againstTrend(0)).toBe('on trend');
  });

  it('one decimal when not whole', () => {
    expect(pctText(1.6)).toBe('+1.6 %');
    expect(pctText(-0.3)).toBe(`${MINUS}0.3 %`);
    expect(againstTrend(1.6)).toBe('1.6 % above trend');
    expect(againstTrend(-0.3, true)).toBe('0.3 % below');
  });
});

const show = (sleep: SleepLiftDto) =>
  render(<SleepLift sleep={sleep} liftName="Bench press" asOf={null} />);

describe('SleepLift', () => {
  it('1.6 and −0.3: no clear difference, and the text, bars and note agree', () => {
    show({
      state: 'shown',
      splitMin: 450,
      longer: { pct: 1.6, days: 7 },
      shorter: { pct: -0.3, days: 7 },
      clear: false,
      basedOn: 14,
    });
    const box = screen.getByTestId('sleep-lift');
    const text = box.textContent!.replace(/\s+/g, ' ');
    expect(text).toContain(
      'No clear difference. After your longer nights (7 h 30+) your top sets were 1.6 % above trend; after shorter ones, 0.3 % below.',
    );
    expect(within(box).getByText('+1.6 %')).toBeTruthy();
    expect(within(box).getByText(`${MINUS}0.3 %`)).toBeTruthy();
    expect(text).toContain('A gap under 2 % counts as no clear difference.');
    // no whole-percent rounding anywhere ("2 %" only in the note)
    expect(text).not.toMatch(/\b2 % above/);
  });

  it('need with 12 or more days (one half under 6): says the halves are short, no plates', () => {
    show({ state: 'need', have: 12, need: 12 });
    expect(
      screen.getByText(
        'Not enough longer and shorter nights yet to compare (12 training days so far)',
      ),
    ).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
    expect(
      screen.getByText(/At least 6 after your longer nights and 6 after your shorter ones/),
    ).toBeTruthy();
  });

  it('need under 12 days: the count and the plates', () => {
    show({ state: 'need', have: 11, need: 12 });
    expect(screen.getByText('Needs 12 training days with sleep data (11 so far)')).toBeTruthy();
    expect(screen.getByRole('img', { name: '11 of 12 training days' })).toBeTruthy();
  });
});
