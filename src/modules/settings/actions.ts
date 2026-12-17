'use server';

import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { ActionError, guarded } from '@/server/actions/guarded';
import { db } from '@/server/db';
import { profile } from '@/server/db/schema';
import { deleteUserAccount, getAccountEmail } from '@/server/data/account';
import { getProfile } from '@/server/data/profile';
import type { SettingsDto } from '@/server/data/settings';
import { sendEmail } from '@/server/email';
import { accountDeletedMessage } from '@/server/email/templates';
import { rescheduleForTimeZone } from '@/server/google/sync';
import { createLimiter } from '@/server/rate-limit';
import {
  DELETED_REDIRECT,
  DeleteAccountInput,
  emailMatches,
  SETTINGS_ERRORS,
  UpdatePreferencesInput,
} from './schema';

// 4a preferences and 4i delete account (spec m4-account-data §1, "Frozen contracts").

/**
 * Saves the signed-in user's units, time zone and/or gym days per week. A new time zone moves
 * an active Fitbit connection's nightly sync to 03:00 in that zone.
 */
export const updatePreferences = guarded(
  UpdatePreferencesInput,
  async ({ userId, input }): Promise<SettingsDto['profile']> => {
    const before = await getProfile(userId);
    const patch: Partial<typeof profile.$inferInsert> = {};
    if (input.units != null) patch.units = input.units;
    if (input.timeZone != null) patch.timeZone = input.timeZone;
    if (input.daysPerWeek != null) patch.daysPerWeek = input.daysPerWeek;
    const [row] = await db.update(profile).set(patch).where(eq(profile.userId, userId)).returning({
      units: profile.units,
      timeZone: profile.timeZone,
      daysPerWeek: profile.daysPerWeek,
    });
    if (!row) throw new Error('profile missing');
    if (input.timeZone != null && input.timeZone !== before.timeZone) {
      await rescheduleForTimeZone(userId, input.timeZone);
    }
    revalidatePath('/settings');
    revalidatePath('/today');
    revalidatePath('/progress');
    revalidatePath('/activity');
    return row;
  },
);

/** 3 an hour per user (architecture.md Actions). */
const deleteLimiter = createLimiter({ limit: 3, windowMs: 60 * 60_000 });

/** Better Auth's cookies (`better-auth.*`, with the `__Secure-` prefix on https; chunked `.0`). */
const AUTH_COOKIE = /^(__Secure-|__Host-)?better-auth\./;
const KNOWN_AUTH_COOKIES = ['session_token', 'session_data', 'dont_remember', 'account_data'];

/** Expires every Better Auth cookie on this response (the sessions are gone with the user). */
async function clearAuthCookies(): Promise<void> {
  const jar = await cookies();
  const names = new Set(
    jar
      .getAll()
      .map((c) => c.name)
      .filter((n) => AUTH_COOKIE.test(n)),
  );
  for (const n of KNOWN_AUTH_COOKIES) {
    names.add(`better-auth.${n}`);
    names.add(`__Secure-better-auth.${n}`);
  }
  for (const name of names) {
    // A __Secure- cookie is only replaced by a Set-Cookie that is itself Secure.
    const secure = name.startsWith('__Secure-') || name.startsWith('__Host-');
    jar.set(name, '', { maxAge: 0, path: '/', httpOnly: true, sameSite: 'lax', secure });
  }
}

/**
 * Deletes the signed-in user's account when `confirmEmail` is its email (trimmed, any case):
 * revokes the Health grant (best effort), deletes every row in one transaction, clears the auth
 * cookies, then sends the confirmation email (best effort). The client wipes its offline data
 * and goes to `redirectTo`.
 */
export const deleteAccount = guarded(
  DeleteAccountInput,
  async ({ userId, input }): Promise<{ redirectTo: typeof DELETED_REDIRECT }> => {
    const email = await getAccountEmail(userId);
    if (!email || !emailMatches(input.confirmEmail, email)) {
      throw new ActionError(SETTINGS_ERRORS.emailMismatch);
    }
    const { email: to } = await deleteUserAccount(userId);
    await clearAuthCookies();
    try {
      await sendEmail({ to, ...accountDeletedMessage() });
    } catch (err) {
      // Never the address: the error name only.
      console.warn(
        '[account] deleted-account email not sent:',
        err instanceof Error ? err.name : 'unknown',
      );
    }
    return { redirectTo: DELETED_REDIRECT };
  },
  { limiter: deleteLimiter },
);
