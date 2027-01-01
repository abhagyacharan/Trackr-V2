import { describe, expect, it } from 'vitest';
import { activeMs, formatClock, isPaused, needsStillGoing, pausedMs, restMs } from './clock';
import type { Pause } from './types';

const at = (time: string) => `2026-12-14T${time}.000Z`;
const t = (time: string) => Date.parse(at(time));
const MIN = 60_000;
const H = 60 * MIN;

const workout = (over: { endedAt?: string | null; pauses?: Pause[] } = {}) => ({
  startedAt: at('18:00:00'),
  endedAt: null,
  pauses: [],
  ...over,
});

describe('activeMs', () => {
  it('is now (or the end) minus the start minus the pauses', () => {
    expect(activeMs(workout(), t('18:38:12'))).toBe(38 * MIN + 12_000);
    const pauses = [{ from: at('18:10:00'), to: at('18:15:00') }];
    expect(activeMs(workout({ pauses }), t('18:30:00'))).toBe(25 * MIN);
    expect(activeMs(workout({ pauses, endedAt: at('19:00:00') }), t('23:00:00'))).toBe(55 * MIN);
  });

  it('stands still while paused', () => {
    const w = workout({ pauses: [{ from: at('18:10:00'), to: null }] });
    expect(activeMs(w, t('18:10:00'))).toBe(10 * MIN);
    expect(activeMs(w, t('20:00:00'))).toBe(10 * MIN);
  });

  it('is never negative, also when the clock went back', () => {
    expect(activeMs(workout(), t('17:50:00'))).toBe(0);
    const w = workout({ pauses: [{ from: at('18:10:00'), to: null }] });
    expect(activeMs(w, t('18:05:00'))).toBe(5 * MIN);
  });
});

describe('isPaused', () => {
  it('only with an open last pause, while it runs', () => {
    const open = [{ from: at('18:10:00'), to: null }];
    expect(isPaused(workout())).toBe(false);
    expect(isPaused(workout({ pauses: open }))).toBe(true);
    expect(isPaused(workout({ pauses: [{ from: at('18:10:00'), to: at('18:11:00') }] }))).toBe(
      false,
    );
    expect(isPaused(workout({ pauses: open, endedAt: at('19:00:00') }))).toBe(false);
  });
});

describe('restMs and pausedMs', () => {
  it('counts from the last set, null before the first', () => {
    expect(restMs(at('18:20:00'), t('18:21:24'))).toBe(84_000);
    expect(restMs(at('18:20:00'), t('18:19:00'))).toBe(0);
    expect(restMs(null, t('18:21:24'))).toBeNull();
  });

  it('counts only the part of a pause inside the range', () => {
    const pauses = [{ from: at('18:10:00'), to: at('18:20:00') }];
    expect(pausedMs(pauses, t('18:15:00'), t('18:30:00'))).toBe(5 * MIN);
    expect(pausedMs(pauses, t('18:25:00'), t('18:30:00'))).toBe(0);
  });
});

describe('formatClock', () => {
  it.each([
    [0, '0:00'],
    [42_999, '0:42'],
    [38 * MIN + 12_000, '38:12'],
    [H - 1, '59:59'],
    [H + 4 * MIN + 12_000, '1:04:12'],
    [25 * H, '25:00:00'],
    [-5, '0:00'],
  ])('%i → %s', (ms, text) => expect(formatClock(ms)).toBe(text));
});

describe('needsStillGoing', () => {
  const start = t('18:00:00');
  it('after 4 hours, not a moment before', () => {
    expect(needsStillGoing(workout(), null, start + 4 * H - 1)).toBe(false);
    expect(needsStillGoing(workout(), null, start + 4 * H)).toBe(true);
  });

  it('counts from the later of the start, the last set and the last Keep going', () => {
    const now = start + 5 * H;
    expect(needsStillGoing(workout(), at('19:08:00'), now)).toBe(false);
    expect(needsStillGoing(workout(), at('19:00:00'), now)).toBe(true);
    expect(needsStillGoing(workout(), at('19:00:00'), now, at('22:30:00'))).toBe(false);
    expect(needsStillGoing(workout(), null, start + 9 * H, at('22:30:00'))).toBe(true);
  });

  it('leaves pauses out and never asks for a finished one', () => {
    const pauses = [{ from: at('19:00:00'), to: at('20:00:00') }];
    expect(needsStillGoing(workout({ pauses }), null, start + 4.5 * H)).toBe(false);
    expect(needsStillGoing(workout({ pauses }), null, start + 5 * H)).toBe(true);
    expect(needsStillGoing(workout({ endedAt: at('19:00:00') }), null, start + 9 * H)).toBe(false);
  });
});
