import { describe, expect, it } from 'vitest';
import { RollupParseError, mergeRollups, parseRollups } from './rollup';

// Shapes as the spike saw them (decisions 2026-12-14): rollupDataPoints newest first,
// civilStartTime/civilEndTime {date, time}, end exclusive; int64 as strings, kcal a float,
// distance in millimetres; days with no data left out.

const civil = (date: string) => {
  const [year, month, day] = date.split('-').map(Number);
  return { date: { year, month, day }, time: {} };
};
const nextDay = (date: string) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const point = (date: string, value: Record<string, unknown>) => ({
  civilStartTime: civil(date),
  civilEndTime: civil(nextDay(date)),
  ...value,
});

describe('parseRollups', () => {
  it('reads steps as int64 strings, newest first, leaving missing days out', () => {
    const json = {
      rollupDataPoints: [
        point('2026-12-14', { steps: { countSum: '8412' } }),
        // 13 Dec has no data: Google leaves it out
        point('2026-12-12', { steps: { countSum: '0' } }),
        point('2026-12-11', { steps: { countSum: '12034' } }),
      ],
    };
    expect(parseRollups('steps', json)).toEqual({
      '2026-12-14': 8412,
      '2026-12-12': 0,
      '2026-12-11': 12034,
    });
  });

  it('counts MODERATE + VIGOROUS active minutes; a LIGHT-only day is 0', () => {
    const json = {
      rollupDataPoints: [
        point('2026-12-14', {
          activeMinutes: {
            activeMinutesRollupByActivityLevel: [
              { activityLevel: 'LIGHT', activeMinutesSum: '140' },
              { activityLevel: 'MODERATE', activeMinutesSum: '22' },
              { activityLevel: 'VIGOROUS', activeMinutesSum: '9' },
            ],
          },
        }),
        point('2026-12-13', {
          activeMinutes: {
            activeMinutesRollupByActivityLevel: [
              { activityLevel: 'LIGHT', activeMinutesSum: '95' },
            ],
          },
        }),
        point('2026-12-12', {
          activeMinutes: {
            activeMinutesRollupByActivityLevel: [
              { activityLevel: 'VIGOROUS', activeMinutesSum: '30' },
            ],
          },
        }),
      ],
    };
    expect(parseRollups('active-minutes', json)).toEqual({
      '2026-12-14': 31,
      '2026-12-13': 0,
      '2026-12-12': 30,
    });
  });

  it('rounds float kcal and includes today when Google sends it', () => {
    const json = {
      rollupDataPoints: [
        point('2026-12-15', { totalCalories: { kcalSum: 812.4999 } }),
        point('2026-12-14', { totalCalories: { kcalSum: 2391.5 } }),
        point('2026-12-13', { totalCalories: { kcalSum: 2104.0273 } }),
      ],
    };
    expect(parseRollups('total-calories', json)).toEqual({
      '2026-12-15': 812,
      '2026-12-14': 2392,
      '2026-12-13': 2104,
    });
  });

  it('turns millimetres into rounded metres', () => {
    const json = {
      rollupDataPoints: [
        point('2026-12-14', { distance: { millimetersSum: '6123499' } }),
        point('2026-12-13', { distance: { millimetersSum: '6123500' } }),
        point('2026-12-12', { distance: { millimetersSum: '400' } }),
      ],
    };
    expect(parseRollups('distance', json)).toEqual({
      '2026-12-14': 6123,
      '2026-12-13': 6124,
      '2026-12-12': 0,
    });
  });

  it('gives an empty record when no day has data (array left out or empty)', () => {
    expect(parseRollups('steps', {})).toEqual({});
    expect(parseRollups('steps', { rollupDataPoints: [] })).toEqual({});
  });

  it('gives null for a point without a value for the type', () => {
    const json = { rollupDataPoints: [point('2026-12-14', {})] };
    expect(parseRollups('steps', json)).toEqual({ '2026-12-14': null });
    expect(parseRollups('total-calories', json)).toEqual({ '2026-12-14': null });
    expect(parseRollups('distance', json)).toEqual({ '2026-12-14': null });
    expect(parseRollups('active-minutes', json)).toEqual({ '2026-12-14': null });
  });

  it('pads single-digit months and days', () => {
    const json = { rollupDataPoints: [point('2027-01-05', { steps: { countSum: '1' } })] };
    expect(parseRollups('steps', json)).toEqual({ '2027-01-05': 1 });
  });

  it('refuses shapes it does not know', () => {
    const bad = [
      null,
      'nope',
      { rollupDataPoints: 'x' },
      { rollupDataPoints: [{ steps: { countSum: '1' } }] }, // no civilStartTime
      { rollupDataPoints: [point('2026-12-14', { steps: { countSum: '-3' } })] },
      { rollupDataPoints: [point('2026-12-14', { steps: { countSum: '1.5' } })] },
      {
        rollupDataPoints: [
          { civilStartTime: { date: { year: 2026, month: 2, day: 30 } }, steps: { countSum: '1' } },
        ],
      },
    ];
    for (const json of bad) expect(() => parseRollups('steps', json)).toThrow(RollupParseError);
  });
});

describe('mergeRollups', () => {
  it('joins the four types by date, null where a type has no day', () => {
    const merged = mergeRollups([
      { type: 'steps', days: { '2026-12-14': 8412, '2026-12-13': 5000 } },
      { type: 'active-minutes', days: { '2026-12-14': 31 } },
      { type: 'total-calories', days: { '2026-12-15': 812, '2026-12-14': 2392 } },
      { type: 'distance', days: { '2026-12-14': 6123 } },
    ]);
    expect(merged).toEqual({
      '2026-12-15': { steps: null, activeMinutes: null, caloriesKcal: 812, distanceM: null },
      '2026-12-14': { steps: 8412, activeMinutes: 31, caloriesKcal: 2392, distanceM: 6123 },
      '2026-12-13': { steps: 5000, activeMinutes: null, caloriesKcal: null, distanceM: null },
    });
  });

  it('merges several windows of one type; a value beats a null', () => {
    const merged = mergeRollups([
      { type: 'steps', days: { '2026-11-20': 100, '2026-12-01': null } },
      { type: 'steps', days: { '2026-12-01': 200 } },
      { type: 'steps', days: { '2026-12-01': null } },
    ]);
    expect(merged['2026-11-20'].steps).toBe(100);
    expect(merged['2026-12-01'].steps).toBe(200);
  });

  it('keeps 0 as a value (LIGHT-only day) and is empty for no parts', () => {
    expect(mergeRollups([{ type: 'active-minutes', days: { '2026-12-13': 0 } }])).toEqual({
      '2026-12-13': { steps: null, activeMinutes: 0, caloriesKcal: null, distanceM: null },
    });
    expect(mergeRollups([])).toEqual({});
  });
});
