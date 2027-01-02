import { describe, expect, it } from 'vitest';
import { cleanName, nameChoices, renameTo, type RenameInput } from './rename';

const DATE = '2026-12-13';
const day = (name: string, lastTrained: string | null = null, isRest = false) => ({
  id: name.toLowerCase(),
  name,
  isRest,
  lastTrained,
});
/** Push was done on DATE; before it Legs, before that Pull. */
const DAYS = [
  day('Push', DATE),
  day('Pull', '2026-12-09'),
  day('Legs', '2026-12-11'),
  day('Rest', null, true),
];
const to = (name: string, over: Partial<RenameInput> = {}) =>
  renameTo({
    kind: 'weights',
    title: 'Push',
    date: DATE,
    days: DAYS,
    sharesDay: false,
    name,
    ...over,
  });

describe('nameChoices', () => {
  it('has each training day once, then Full body', () => {
    expect(nameChoices(DAYS)).toEqual(['Push', 'Pull', 'Legs', 'Full body']);
    expect(nameChoices([day('Full Body'), day('Push'), day('push')])).toEqual([
      'Full Body',
      'Push',
    ]);
    expect(nameChoices([])).toEqual(['Full body']);
  });
});

it('cleanName makes one trimmed line', () => {
  expect(cleanName('  Back \n and\tarms ')).toBe('Back and arms');
  expect(cleanName(' \u0000 ')).toBe('');
});

describe('renameTo', () => {
  it('the split day it has: nothing changes', () => {
    expect(to('Push')).toMatchObject({
      splitDayId: 'push',
      note: 'From your split. Pull is next.',
    });
  });

  it('a name outside the split: next up stays where it was', () => {
    expect(to('Full body')).toEqual({
      name: 'Full body',
      splitDayId: null,
      title: 'Full body',
      note: 'Push stays next in your split. Compared with your other Full body sessions.',
      toast: 'Renamed to Full body. Push is next',
    });
    // Nothing trained before it: what was planned is still what comes next.
    expect(to('Full body', { days: [day('Pull'), day('Push', DATE)] }).note).toContain(
      'Push stays next',
    );
    // Push twice in a row: without the second, Pull comes after the first.
    const twice = [{ ...DAYS[0], trainedBefore: '2026-12-12' }, ...DAYS.slice(1)];
    expect(to('Full body', { days: twice })).toMatchObject({
      note: 'Pull is next in your split. Compared with your other Full body sessions.',
      toast: 'Renamed to Full body. Pull is next',
    });
    // Nothing at all before it: the split's first.
    const only = [day('Pull'), { ...day('Push', DATE), trainedBefore: null }];
    expect(to('Full body', { days: only }).note).toContain('Pull is next');
    // Push was picked out of turn: the turn was Legs'.
    const days = [day('Push', DATE), day('Pull', '2026-12-11'), day('Legs', '2026-12-09')];
    expect(to('Full body', { days }).note).toContain('Legs is next in your split.');
    // Already outside the split.
    expect(to('Arms', { title: 'Full body', days: [day('Push'), ...DAYS.slice(1)] }).note).toBe(
      'Push stays next in your split. Compared with your other Arms sessions.',
    );
  });

  it('another split day counts as that day, also when typed', () => {
    for (const name of ['Pull', 'pull']) {
      expect(to(name)).toEqual({
        name: 'Pull',
        splitDayId: 'pull',
        title: 'Pull',
        note: 'Counts as Pull in your split, so Legs is next. Compared with your other Pull sessions.',
        toast: 'Renamed to Pull. Legs is next',
      });
    }
    // The Rest day after it is not a session.
    expect(to('Legs').toast).toBe('Renamed to Legs. Push is next');
    // "Rest" is a Rest day, not one to count as.
    expect(to('Rest').splitDayId).toBeNull();
  });

  it('says nothing about next up when a later day was trained since', () => {
    const days = [day('Push', DATE), day('Pull', '2026-12-15'), day('Legs', '2026-12-11')];
    expect(to('Full body', { days })).toMatchObject({
      splitDayId: null,
      note: 'Compared with your other Full body sessions.',
      toast: 'Renamed to Full body',
    });
    expect(to('Push', { days }).note).toBe('From your split.');
    expect(to('Legs', { days }).note).toBe(
      'Counts as Legs in your split. Compared with your other Legs sessions.',
    );
  });

  it('leaves the split alone without one, or when another session has the day', () => {
    for (const over of [{ days: [] }, { sharesDay: true }]) {
      const r = to('Full body', over);
      expect(r).not.toHaveProperty('splitDayId');
      expect(r.note).toBe('Compared with your other Full body sessions.');
    }
  });

  it('other kinds have a name and no split; empty is their own name again', () => {
    const run = { kind: 'walking', title: 'Walking' } as const;
    expect(to('Treadmill', run)).toEqual({
      name: 'Treadmill',
      title: 'Treadmill',
      note: 'Compared with your other Treadmill activities from now on.',
      toast: 'Renamed to Treadmill',
    });
    expect(to('', { ...run, title: 'Treadmill' })).toMatchObject({ name: null, title: 'Walking' });
  });
});
