import { describe, expect, it } from 'vitest';
import { editedTimes, finishDay } from './summary-times';

const LONDON = 'Europe/London';
const at = (iso: string) => `${iso}:42.000Z`;
/** 17:31 to 18:35 on 13 December, London. */
const PUSH = { startedAt: at('2026-12-13T17:31'), endedAt: at('2026-12-13T18:35') };
const LATE = { startedAt: at('2026-12-13T23:30'), endedAt: at('2026-12-14T00:20') };
const NOW = Date.parse('2026-12-20T12:00:00Z');

const edit = (w: typeof PUSH, start: string, end: string, tz = LONDON, now = NOW) => {
  const r = editedTimes(w, { start, end }, tz, now);
  return r.ok ? [r.times.startedAt, r.times.endedAt] : r.error;
};
const AFTER = 'The finish has to be after the start.';

describe('editedTimes', () => {
  it('leaves untouched fields as they were, to the second', () => {
    expect(editedTimes(PUSH, { start: '17:31', end: '18:35' }, LONDON, NOW)).toEqual({
      ok: true,
      changed: false,
      times: PUSH,
    });
    expect(edit(PUSH, '17:31', '18:20')).toEqual([PUSH.startedAt, '2026-12-13T18:20:00.000Z']);
    expect(edit(PUSH, '17:10', '18:35')).toEqual(['2026-12-13T17:10:00.000Z', PUSH.endedAt]);
  });

  it('refuses a finish before the start, and an empty time', () => {
    expect(edit(PUSH, '17:31', '17:12')).toBe(AFTER);
    expect(edit(PUSH, '17:31', '17:31')).toBe(AFTER);
    expect(edit(PUSH, '18:40', '18:35')).toBe(AFTER);
    expect(edit(PUSH, '', '18:35')).toBe('Enter both times.');
  });

  it('works over midnight, both ways', () => {
    expect(edit(LATE, '23:30', '00:45')).toEqual([LATE.startedAt, '2026-12-14T00:45:00.000Z']);
    expect(edit(LATE, '23:30', '23:55')).toEqual([LATE.startedAt, '2026-12-13T23:55:00.000Z']);
    expect(edit(LATE, '00:05', '00:20')).toEqual(['2026-12-14T00:05:00.000Z', LATE.endedAt]);
    const evening = { startedAt: at('2026-12-13T23:00'), endedAt: at('2026-12-13T23:50') };
    expect(edit(evening, '23:00', '00:20')).toEqual([
      evening.startedAt,
      '2026-12-14T00:20:00.000Z',
    ]);
  });

  it('shortens one that was forgotten until the next morning', () => {
    const forgotten = { startedAt: at('2026-12-13T18:00'), endedAt: at('2026-12-14T08:00') };
    expect(edit(forgotten, '18:00', '19:10')).toEqual([
      forgotten.startedAt,
      '2026-12-13T19:10:00.000Z',
    ]);
  });

  it('reads the times in the profile’s time zone, across a clock change too', () => {
    // 17:31Z is 23:01 in Kolkata, 18:35Z is 00:05 the day after.
    expect(edit(PUSH, '23:01', '23:45', 'Asia/Kolkata')).toEqual([
      PUSH.startedAt,
      '2026-12-13T18:15:00.000Z',
    ]);
    // 25 October 2026, London: 02:00 becomes 01:00.
    const w = { startedAt: at('2026-10-24T22:30'), endedAt: at('2026-10-25T00:10') }; // 23:30–01:10
    expect(edit(w, '23:30', '03:00')).toEqual([w.startedAt, '2026-10-25T03:00:00.000Z']);
  });

  it('refuses a finish that is still to come', () => {
    const now = Date.parse('2026-12-13T18:40:00Z');
    expect(edit(PUSH, '17:31', '19:30', LONDON, now)).toBe("The finish can't be in the future.");
    expect(edit(PUSH, '17:31', '18:40', LONDON, now)).toHaveLength(2);
  });
});

describe('finishDay', () => {
  it('names the next day only when it ended there', () => {
    expect(finishDay(PUSH, LONDON)).toBeNull();
    expect(finishDay(LATE, LONDON)).toBe('2026-12-14');
    expect(finishDay(PUSH, 'Asia/Kolkata')).toBe('2026-12-14');
  });
});
