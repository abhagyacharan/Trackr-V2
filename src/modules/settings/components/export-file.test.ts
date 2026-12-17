import { describe, expect, it } from 'vitest';
import { deletionRows, filenameFromDisposition, formatSize, includedLines } from './export-file';

const counts = {
  sets: 1284,
  daysLogged: 96,
  fitbitDays: 64,
  habits: 6,
  exercises: 24,
  splitDays: 4,
};

describe('filenameFromDisposition', () => {
  it('reads the quoted file name', () => {
    expect(
      filenameFromDisposition('attachment; filename="trackr-export-2026-12-13.json"', 'json'),
    ).toBe('trackr-export-2026-12-13.json');
  });
  it('falls back by format when the header is missing', () => {
    expect(filenameFromDisposition(null, 'json')).toBe('trackr-export.json');
    expect(filenameFromDisposition('attachment', 'csv')).toBe('trackr-export.zip');
  });
  it('never keeps a path', () => {
    expect(filenameFromDisposition('attachment; filename="../x/y.json"', 'json')).not.toMatch(
      /[\\/]/,
    );
  });
});

describe('formatSize', () => {
  it('uses B, KB and MB', () => {
    expect(formatSize(820)).toBe('820 B');
    expect(formatSize(412 * 1024)).toBe('412 KB');
    expect(formatSize(1.5 * 1024 * 1024)).toBe('1.5 MB');
  });
});

describe('counts wording', () => {
  it('lists what 4h includes, with the counts', () => {
    expect(includedLines(counts)).toEqual([
      'Profile and preferences',
      'Split and its days',
      '24 exercises',
      '1,284 sets',
      '6 habits and their ticks',
      '64 Fitbit days (activity, sleep, heart)',
    ]);
  });
  it('leaves Fitbit out when there are no days, and says one set in the singular', () => {
    const lines = includedLines({ ...counts, sets: 1, fitbitDays: 0 });
    expect(lines).toContain('1 set');
    expect(lines.some((l) => l.includes('Fitbit'))).toBe(false);
  });
  it('gives the rows of 4i', () => {
    expect(deletionRows(counts)).toEqual([
      ['sets', '1,284'],
      ['days logged', '96'],
      ['Fitbit days (activity, sleep, heart)', '64'],
      ['habits and their ticks', '6'],
    ]);
  });
});
