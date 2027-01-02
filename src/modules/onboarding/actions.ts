'use server';

import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { isTimeZone } from '@/lib/time-zone';
import { ActionError, guarded } from '@/server/actions/guarded';
import { db } from '@/server/db';
import { profile, splitDay, splitDayExercise } from '@/server/db/schema';
import { stepName, STEPS, type OnboardingStep } from '@/server/data/onboarding';
import { ensureProfile } from '@/server/data/profile';
import { adoptCatalogExercise, getSplitEditor, lockUser } from '@/server/data/split';
import { splitHasEdits } from './components/template-match';
import { TEMPLATES } from './templates';

const Input = z.discriminatedUnion('step', [
  z.object({
    step: z.literal('about'),
    experience: z.enum(['new', 'returning', 'regular']),
    goal: z.enum(['strength', 'muscle', 'fit']),
  }),
  z.object({
    step: z.literal('week'),
    daysPerWeek: z.number().int().min(1).max(7),
    units: z.enum(['kg', 'lb']),
    timeZone: z.string().refine(isTimeZone),
  }),
  z.object({
    step: z.literal('split'),
    template: z.enum(['full_body', 'upper_lower', 'ppl', 'bro', 'empty']),
    /** The user said yes to losing the edits they made to the split. */
    replace: z.boolean().optional(),
  }),
  z.object({ step: z.literal('finish') }),
]);

const NEXT: Record<'about' | 'week' | 'split' | 'finish', OnboardingStep | null> = {
  about: 'week',
  week: 'split',
  split: 'edit',
  finish: null,
};

/**
 * Saves one onboarding step and moves on (profile.onboarding_step 1 about, 2 week, 3 split,
 * 4 edit, null when finished). A step can be saved again (after Back) and then sets the step
 * after it; one later than the user's current step, a later step than the current one, or any step once finished, is
 * 'invalid'. The split step replaces the user's split with the template; when the split has edits it
 * answers 'has_edits' unless `replace` is set. Checked here, under the lock, because 0j may have been
 * rendered before the last edit was saved.
 */
export const saveOnboarding = guarded(Input, async ({ userId, input }) => {
  await ensureProfile(userId);
  const nextStep = await db.transaction(async (tx) => {
    await lockUser(tx, userId);
    const [row] = await tx
      .select({ step: profile.onboardingStep })
      .from(profile)
      .where(eq(profile.userId, userId));
    const current = stepName(row?.step ?? null);
    if (!current) throw new ActionError('invalid');
    const wanted = input.step === 'finish' ? 'edit' : input.step;
    if (STEPS.indexOf(wanted) > STEPS.indexOf(current)) throw new ActionError('invalid');
    const next = NEXT[input.step];

    const patch: Partial<typeof profile.$inferInsert> = {};
    if (input.step === 'about') {
      patch.experience = input.experience;
      patch.goal = input.goal;
    } else if (input.step === 'week') {
      patch.daysPerWeek = input.daysPerWeek;
      patch.units = input.units;
      patch.timeZone = input.timeZone;
    } else if (input.step === 'split') {
      if (!input.replace && splitHasEdits(await getSplitEditor(userId, tx)))
        throw new ActionError('has_edits');
      await tx.delete(splitDay).where(eq(splitDay.userId, userId));
      for (const [position, day] of TEMPLATES[input.template].entries()) {
        const [created] = await tx
          .insert(splitDay)
          .values({ userId, position, name: day.name, isRest: day.isRest })
          .returning({ id: splitDay.id });
        let i = 0;
        for (const key of day.exercises) {
          const exerciseId = await adoptCatalogExercise(tx, userId, key);
          if (!exerciseId) continue;
          await tx
            .insert(splitDayExercise)
            .values({ splitDayId: created!.id, exerciseId, userId, position: i++ })
            .onConflictDoNothing();
        }
      }
    } else {
      patch.onboardedAt = new Date();
    }
    patch.onboardingStep = next ? STEPS.indexOf(next) + 1 : null;
    await tx.update(profile).set(patch).where(eq(profile.userId, userId));
    return next;
  });
  revalidatePath('/today');
  revalidatePath('/settings/split');
  revalidatePath('/onboarding');
  return { nextStep };
});
