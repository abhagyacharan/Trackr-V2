import { eq } from 'drizzle-orm';
import { db } from '../db';
import { user, verification } from '../db/schema';
import { revokeGrant } from '../google/sync';
import { AccountNotFoundError } from './settings';

// 4i delete account (spec m4-account-data §1). Every user-owned table cascades from `user`
// (architecture.md "Data model", Deleted with account), so one DELETE removes everything.

/** The signed-in user's email, or null when the user is gone. */
export async function getAccountEmail(userId: string): Promise<string | null> {
  const [row] = await db
    .select({ email: user.email })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  return row?.email ?? null;
}

/**
 * Deletes the signed-in user's account for good: first revokes the Health grant at Google (best
 * effort: a failure is logged by name only and the delete goes on), then in one transaction
 * deletes the user's pending reset tokens (Better Auth keeps the user id as their value) and
 * the `user` row; every other row cascades. Returns the address for the confirmation email.
 * Throws AccountNotFoundError when there is no such user.
 */
export async function deleteUserAccount(userId: string): Promise<{ email: string }> {
  await revokeGrant(userId);
  return db.transaction(async (tx) => {
    await tx.delete(verification).where(eq(verification.value, userId));
    const [gone] = await tx
      .delete(user)
      .where(eq(user.id, userId))
      .returning({ email: user.email });
    if (!gone) throw new AccountNotFoundError();
    return { email: gone.email };
  });
}
