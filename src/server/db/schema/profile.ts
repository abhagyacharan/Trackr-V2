import { sql } from 'drizzle-orm';
import { check, pgTable, smallint, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from './auth';

// One row per user, created with the user (architecture.md "Data model").
export const profile = pgTable(
  'profile',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    experience: text('experience', { enum: ['new', 'returning', 'regular'] }),
    goal: text('goal', { enum: ['strength', 'muscle', 'fit'] }),
    daysPerWeek: smallint('days_per_week'),
    units: text('units', { enum: ['kg', 'lb'] })
      .notNull()
      .default('kg'),
    timeZone: text('time_zone').notNull().default('UTC'),
    // 1..4 while onboarding, null when done.
    onboardingStep: smallint('onboarding_step').default(1),
    onboardedAt: timestamp('onboarded_at', { withTimezone: true }),
    plan: text('plan', { enum: ['free'] })
      .notNull()
      .default('free'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    check('profile_experience_check', sql`${t.experience} in ('new', 'returning', 'regular')`),
    check('profile_goal_check', sql`${t.goal} in ('strength', 'muscle', 'fit')`),
    check('profile_days_per_week_check', sql`${t.daysPerWeek} between 1 and 7`),
    check('profile_units_check', sql`${t.units} in ('kg', 'lb')`),
    check('profile_onboarding_step_check', sql`${t.onboardingStep} between 1 and 4`),
    check('profile_plan_check', sql`${t.plan} in ('free')`),
  ],
);
