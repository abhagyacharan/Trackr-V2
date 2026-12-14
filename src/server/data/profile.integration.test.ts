import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { db } from '@/server/db';
import { profile, user } from '@/server/db/schema';
import { cleanup, newEmail, newIp, signUp } from '../../../tests/setup/auth-kit';
import { ensureProfile, getProfile, ProfileNotFoundError } from './profile';

const userIds: string[] = [];
const ips: string[] = [];

async function newUser(tz: string) {
  const ip = newIp();
  ips.push(ip);
  const { userId } = await signUp({ email: newEmail(), ip, tz });
  userIds.push(userId!);
  return userId!;
}

afterEach(async () => {
  await cleanup(userIds.splice(0), ips.splice(0));
});

describe('getProfile', () => {
  it("returns only the asked user's row: user B never gets A's", async () => {
    const a = await newUser('Europe/London');
    const b = await newUser('Asia/Kolkata');
    await db.update(profile).set({ daysPerWeek: 4, units: 'lb' }).where(eq(profile.userId, a));

    const pa = await getProfile(a);
    const pb = await getProfile(b);
    expect(pa).toEqual({
      userId: a,
      units: 'lb',
      timeZone: 'Europe/London',
      daysPerWeek: 4,
      onboardingStep: 1,
      plan: 'free',
    });
    expect(pb).toEqual({
      userId: b,
      units: 'kg',
      timeZone: 'Asia/Kolkata',
      daysPerWeek: null,
      onboardingStep: 1,
      plan: 'free',
    });
  });

  it('creates a default row if the one made at sign-up is missing', async () => {
    const a = await newUser('Europe/London');
    await db.delete(profile).where(eq(profile.userId, a));
    const p = await getProfile(a);
    expect(p).toMatchObject({ userId: a, timeZone: 'UTC', units: 'kg', onboardingStep: 1 });
  });

  it('throws for a user that does not exist and creates nothing', async () => {
    await expect(getProfile('no-such-user')).rejects.toBeInstanceOf(ProfileNotFoundError);
    const rows = await db.select().from(profile).where(eq(profile.userId, 'no-such-user'));
    expect(rows).toEqual([]);
  });
});

describe('ensureProfile', () => {
  it('is idempotent and never overwrites an existing row', async () => {
    const a = await newUser('Europe/London');
    await ensureProfile(a, { timeZone: 'Asia/Kolkata' });
    await ensureProfile(a);
    const rows = await db.select().from(profile).where(eq(profile.userId, a));
    expect(rows).toHaveLength(1);
    expect(rows[0].timeZone).toBe('Europe/London');
  });

  it('deletes the profile with the user', async () => {
    const a = await newUser('UTC');
    await db.delete(user).where(eq(user.id, a));
    expect(await db.select().from(profile).where(eq(profile.userId, a))).toEqual([]);
  });
});
