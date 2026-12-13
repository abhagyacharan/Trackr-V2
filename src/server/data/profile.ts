import { eq, sql } from 'drizzle-orm';
import { isTimeZone } from '@/lib/time-zone';
import { db } from '../db';
import { profile, user } from '../db/schema';

export type Profile = {
  userId: string;
  units: 'kg' | 'lb';
  timeZone: string;
  daysPerWeek: number | null;
  onboardingStep: number | null;
  plan: 'free';
};

export class ProfileNotFoundError extends Error {
  constructor() {
    super('Profile not found');
    this.name = 'ProfileNotFoundError';
  }
}

const columns = {
  userId: profile.userId,
  units: profile.units,
  timeZone: profile.timeZone,
  daysPerWeek: profile.daysPerWeek,
  onboardingStep: profile.onboardingStep,
  plan: profile.plan,
};

/**
 * Creates the user's profile row if it does not exist yet (idempotent). Only inserts for a
 * user that exists, so a stray id never creates anything.
 */
export async function ensureProfile(
  userId: string,
  opts: { timeZone?: string } = {},
): Promise<void> {
  const timeZone = opts.timeZone && isTimeZone(opts.timeZone) ? opts.timeZone : 'UTC';
  await db.execute(sql`
    insert into ${profile} (user_id, time_zone)
    select ${user.id}, ${timeZone} from ${user} where ${user.id} = ${userId}
    on conflict (user_id) do nothing
  `);
}

/**
 * The signed-in user's profile, filtered by `userId`. The row is normally created with the
 * user; if that insert was lost, a default row is created here. Throws ProfileNotFoundError
 * when the user itself does not exist.
 */
export async function getProfile(userId: string): Promise<Profile> {
  const read = () => db.select(columns).from(profile).where(eq(profile.userId, userId)).limit(1);
  let [row] = await read();
  if (!row) {
    await ensureProfile(userId);
    [row] = await read();
  }
  if (!row) throw new ProfileNotFoundError();
  return row;
}
