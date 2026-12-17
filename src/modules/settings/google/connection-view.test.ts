import { describe, expect, it } from 'vitest';
import {
  connectionKind,
  formatClock,
  formatRange,
  formatStamp,
  formatWhen,
} from './connection-view';

describe('connectionKind', () => {
  it('maps status and lastError to the four words', () => {
    expect(connectionKind({ status: 'none', lastError: null })).toBe('none');
    expect(connectionKind({ status: 'active', lastError: null })).toBe('connected');
    expect(connectionKind({ status: 'expired', lastError: null })).toBe('expired');
    expect(connectionKind({ status: 'expired', lastError: 'x' })).toBe('expired');
    expect(connectionKind({ status: 'error', lastError: null })).toBe('failed');
    expect(connectionKind({ status: 'active', lastError: 'http_500' })).toBe('failed');
  });
});

describe('formatting', () => {
  it('reads instants in the profile time zone', () => {
    expect(formatClock('2026-12-13T18:20:00Z', 'Europe/London')).toBe('18:20');
    expect(formatClock('2026-12-13T18:20:00Z', 'Asia/Kolkata')).toBe('23:50');
    expect(formatWhen('2026-12-11T23:30:00Z', 'Asia/Kolkata')).toBe('Sat 12 Dec');
  });
  it('says Today for the same local day, else the date', () => {
    const now = new Date('2026-12-13T20:00:00Z');
    expect(formatStamp('2026-12-13T18:20:00Z', 'Europe/London', now)).toBe('Today 18:20');
    expect(formatStamp('2026-12-11T22:05:00Z', 'Europe/London', now)).toBe('Fri 11 Dec 22:05');
  });
  it('prints a range with the years only where they differ', () => {
    expect(formatRange('2026-10-11', '2026-12-13')).toBe('11 Oct to 13 Dec 2026');
    expect(formatRange('2025-12-20', '2026-01-02')).toBe('20 Dec 2025 to 2 Jan 2026');
  });
});
