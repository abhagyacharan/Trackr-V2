import { describe, expect, it } from 'vitest';
import { BELOW, NO_HRV, WELL, metric } from './ready-fixtures';
import { direction, reasonParts, stillCount, stripSummary, valueText } from './ready-text';

const line = (parts: ReturnType<typeof reasonParts>) =>
  parts
    .map((p) => (p.kind === 'value' ? `${p.lead} ${p.value} (${p.normal})` : p.text))
    .join(' · ');

describe('valueText', () => {
  it('gives each value its unit', () => {
    expect(valueText('sleep', 340)).toBe('5 h 40');
    expect(valueText('hrv', 31.4)).toBe('31 ms');
    expect(valueText('rhr', 57.5)).toBe('58 bpm');
  });
});

describe('reasonParts', () => {
  it('below: the metrics that moved the word, sleep saying "your normal"', () => {
    expect(line(reasonParts(BELOW.metrics))).toBe(
      'Slept 5 h 40 (your normal 7 h 10) · HRV 31 ms (normal 42)',
    );
  });

  it('well: the metrics above their normal, resting HR left out', () => {
    expect(line(reasonParts(WELL.metrics))).toBe(
      'Slept 7 h 55 (your normal 7 h 10) · HRV 49 ms (normal 42)',
    );
  });

  it('nothing moved: every counted metric, then the missing one', () => {
    expect(line(reasonParts(NO_HRV.metrics))).toBe(
      'Slept 6 h 50 (your normal 7 h 10) · resting HR 57 bpm (normal 57) · no HRV last night',
    );
  });

  it('starts with a capital when resting HR comes first', () => {
    const parts = reasonParts([
      metric('sleep', null, 430, null),
      metric('hrv', null, null, null),
      metric('rhr', 62, 57, 'worse'),
    ]);
    expect(line(parts)).toBe('Resting HR 62 bpm (your normal 57) · no sleep recorded last night');
  });

  it('a metric with no normal yet is left out quietly', () => {
    const parts = reasonParts([metric('hrv', 40, null, null), metric('rhr', null, null, null)]);
    expect(parts).toEqual([]);
  });
});

describe('direction', () => {
  it('is the direction of the number, not good or bad', () => {
    expect(direction(metric('rhr', 62, 57, 'worse'))).toBe('above');
    expect(direction(metric('sleep', 340, 430, 'worse'))).toBe('below');
    expect(direction(metric('hrv', 49, 42, 'better'))).toBe('above');
    expect(direction(metric('rhr', 57, 57, 'normal'))).toBe('normal');
    expect(direction(metric('hrv', null, 42, null))).toBeNull();
  });
});

describe('stillCount', () => {
  it('names the others that still count', () => {
    expect(stillCount(NO_HRV.metrics, 'hrv')).toBe('Sleep and resting heart rate');
    expect(
      stillCount([metric('hrv', null, 42, null), metric('rhr', 57, 57, 'normal')], 'hrv'),
    ).toBe('Resting heart rate');
  });
});

describe('stripSummary', () => {
  it('says the days recorded, the normal, the range and today', () => {
    expect(stripSummary(BELOW.metrics[0])).toBe(
      'Sleep, last 14 days (14 recorded), your normal 7 hours 10 minutes, normal range 6 hours 25 minutes to 7 hours 55 minutes. Today 5 hours 40 minutes, below your normal.',
    );
  });

  it('says when today is missing', () => {
    expect(stripSummary(NO_HRV.metrics[1])).toBe(
      'HRV, last 14 days (12 recorded), your normal 42 milliseconds, normal range 38 milliseconds to 46 milliseconds. Nothing recorded today.',
    );
  });
});
