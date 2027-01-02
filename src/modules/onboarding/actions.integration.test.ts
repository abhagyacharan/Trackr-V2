import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { db } from '@/server/db';
import { exercise, profile, splitDay } from '@/server/db/schema';
import { getOnboardingState } from '@/server/data/onboarding';
import { getSplitEditor } from '@/server/data/split';
import { cleanup } from '../../../tests/setup/auth-kit';
import { acting } from '../../../tests/setup/action-kit';
import { addExercise, makeUser, type TestUser } from '../../../tests/setup/lift-kit';
import { TEMPLATES } from './templates';

vi.mock('@/server/auth/session', async () => {
  const { sessionUser } = await import('../../../tests/setup/action-kit');
  return { getUser: async () => sessionUser() };
});
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

const { saveOnboarding } = await import('./actions');

const userIds: string[] = [];
const ips: string[] = [];
afterAll(() => cleanup(userIds, ips));
const as = async (): Promise<TestUser> => (acting.user = await makeUser(ips, userIds));

const about = { step: 'about', experience: 'regular', goal: 'muscle' } as const;
const week = { step: 'week', daysPerWeek: 4, units: 'lb', timeZone: 'Asia/Kolkata' } as const;

describe('saveOnboarding', () => {
  it('validates input', async () => {
    await as();
    const bad: unknown[] = [
      { step: 'about', experience: 'pro', goal: 'fit' },
      { step: 'week', daysPerWeek: 0, units: 'kg', timeZone: 'UTC' },
      { step: 'week', daysPerWeek: 8, units: 'kg', timeZone: 'UTC' },
      { step: 'week', daysPerWeek: 3, units: 'stone', timeZone: 'UTC' },
      { step: 'week', daysPerWeek: 3, units: 'kg', timeZone: 'Mars/Base' },
      { step: 'split', template: 'crossfit' },
      { step: 'nope' },
    ];
    for (const input of bad) {
      // @ts-expect-error invalid on purpose
      expect((await saveOnboarding(input)).ok, JSON.stringify(input)).toBe(false);
    }
    acting.user = null;
    expect((await saveOnboarding(about)).ok).toBe(false);
  });

  it('walks the steps in order, saving the profile and resuming', async () => {
    const u = await as();
    expect((await getOnboardingState(u.userId)).step).toBe('about');

    expect(await saveOnboarding(about)).toEqual({ ok: true, data: { nextStep: 'week' } });
    let state = await getOnboardingState(u.userId);
    expect(state.step).toBe('week');
    expect(state.profile).toMatchObject({ experience: 'regular', goal: 'muscle' });

    expect(await saveOnboarding(week)).toEqual({ ok: true, data: { nextStep: 'split' } });
    state = await getOnboardingState(u.userId);
    expect(state).toEqual({
      step: 'split',
      profile: {
        experience: 'regular',
        goal: 'muscle',
        daysPerWeek: 4,
        units: 'lb',
        timeZone: 'Asia/Kolkata',
      },
      suggestedTemplate: 'upper_lower',
    });

    expect(await saveOnboarding({ step: 'split', template: 'ppl' })).toEqual({
      ok: true,
      data: { nextStep: 'edit' },
    });
    expect((await getOnboardingState(u.userId)).step).toBe('edit');

    expect(await saveOnboarding({ step: 'finish' })).toEqual({
      ok: true,
      data: { nextStep: null },
    });
    expect((await getOnboardingState(u.userId)).step).toBeNull();
    const [p] = await db.select().from(profile).where(eq(profile.userId, u.userId));
    expect(p?.onboardedAt).toBeInstanceOf(Date);
    expect(p?.onboardingStep).toBeNull();
  });

  it('refuses a step ahead of the current one, and any step once finished', async () => {
    const u = await as();
    expect(await saveOnboarding({ step: 'split', template: 'ppl' })).toEqual({
      ok: false,
      error: 'invalid',
    });
    expect(await saveOnboarding({ step: 'finish' })).toEqual({ ok: false, error: 'invalid' });
    await saveOnboarding(about);
    expect(await saveOnboarding({ step: 'finish' })).toEqual({ ok: false, error: 'invalid' });
    await saveOnboarding(week);
    await saveOnboarding({ step: 'split', template: 'empty' });
    expect(await saveOnboarding({ step: 'finish' })).toEqual({
      ok: true,
      data: { nextStep: null },
    });
    expect(await saveOnboarding(about)).toEqual({ ok: false, error: 'invalid' });
    expect(await saveOnboarding({ step: 'split', template: 'ppl' })).toEqual({
      ok: false,
      error: 'invalid',
    });
    expect((await getSplitEditor(u.userId)).days).toEqual([]);
  });

  it('Back: re-saving an earlier step goes on from it', async () => {
    const u = await as();
    await saveOnboarding(about);
    await saveOnboarding(week);
    expect(await saveOnboarding(about)).toEqual({ ok: true, data: { nextStep: 'week' } });
    expect((await getOnboardingState(u.userId)).step).toBe('week');
  });

  it('applies a template with Rest entries and replaces it without duplicating exercises', async () => {
    const u = await as();
    await saveOnboarding(about);
    await saveOnboarding(week);
    const mine = await addExercise(u.userId, 'Barbell row', { archived: true });

    await saveOnboarding({ step: 'split', template: 'ppl' });
    let split = await getSplitEditor(u.userId);
    expect(split.days.map((d) => [d.name, d.isRest, d.position])).toEqual([
      ['Push', false, 0],
      ['Pull', false, 1],
      ['Legs', false, 2],
      ['Rest', true, 3],
    ]);
    expect(split.days[0]!.exercises.map((e) => e.catalogKey)).toEqual([
      ...TEMPLATES.ppl[0]!.exercises,
    ]);
    expect(split.days[3]!.exercises).toEqual([]);
    // the archived own row was reused and unarchived
    expect(split.days[1]!.exercises.map((e) => e.id)).toContain(mine);
    const countAfterFirst = (await db.select().from(exercise).where(eq(exercise.userId, u.userId)))
      .length;

    // Back and choose again, same then another template
    // (the reused own row is not the catalogue's, so this split counts as edited: `replace`)
    await saveOnboarding({ step: 'split', template: 'ppl', replace: true });
    expect((await db.select().from(exercise).where(eq(exercise.userId, u.userId))).length).toBe(
      countAfterFirst,
    );

    await saveOnboarding({ step: 'split', template: 'bro', replace: true });
    split = await getSplitEditor(u.userId);
    expect(split.days.map((d) => d.name)).toEqual([
      'Chest',
      'Back',
      'Shoulders',
      'Arms',
      'Legs',
      'Rest',
    ]);
    const rows = await db.select().from(exercise).where(eq(exercise.userId, u.userId));
    expect(new Set(rows.map((r) => r.nameKey)).size).toBe(rows.length);

    await saveOnboarding({ step: 'split', template: 'empty', replace: true });
    expect((await getSplitEditor(u.userId)).days).toEqual([]);
  });

  it('a split with edits is replaced only when the user said so', async () => {
    const u = await as();
    await saveOnboarding(about);
    await saveOnboarding(week);
    await saveOnboarding({ step: 'split', template: 'ppl' });
    const [push] = (await getSplitEditor(u.userId)).days;
    await db.update(splitDay).set({ name: 'Chest day' }).where(eq(splitDay.id, push!.id));
    const edited = await getSplitEditor(u.userId);

    for (const template of ['ppl', 'bro', 'empty'] as const)
      expect(await saveOnboarding({ step: 'split', template })).toEqual({
        ok: false,
        error: 'has_edits',
      });
    expect(await getSplitEditor(u.userId)).toEqual(edited);

    expect(await saveOnboarding({ step: 'split', template: 'ppl', replace: true })).toEqual({
      ok: true,
      data: { nextStep: 'edit' },
    });
    expect((await getSplitEditor(u.userId)).days[0]!.name).toBe('Push');
  });

  it('only touches the signed-in user', async () => {
    const ua = await as();
    await saveOnboarding(about);
    await saveOnboarding(week);
    await saveOnboarding({ step: 'split', template: 'full_body' });
    const before = await getSplitEditor(ua.userId);
    const ub = await as();
    await saveOnboarding(about);
    await saveOnboarding(week);
    await saveOnboarding({ step: 'split', template: 'bro' });
    expect(await getSplitEditor(ua.userId)).toEqual(before);
    expect((await getOnboardingState(ub.userId)).step).toBe('edit');
  });
});

describe('getOnboardingState', () => {
  it('suggests by days per week', async () => {
    const u = await as();
    expect(await getOnboardingState(u.userId)).toMatchObject({
      step: 'about',
      suggestedTemplate: 'full_body',
      profile: { experience: null, goal: null, daysPerWeek: null },
    });
    for (const [days, want] of [
      [2, 'full_body'],
      [4, 'upper_lower'],
      [6, 'ppl'],
    ] as const) {
      await db.update(profile).set({ daysPerWeek: days }).where(eq(profile.userId, u.userId));
      expect((await getOnboardingState(u.userId)).suggestedTemplate).toBe(want);
    }
  });
});
