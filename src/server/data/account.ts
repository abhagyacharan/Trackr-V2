import { eq } from 'drizzle-orm';
import { db } from '../db';
import { user, verification } from '../db/schema';
import { readStoredGrant, revokeStoredGrant } from '../google/sync';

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
 * Deletes the signed-in user's account for good. Reads the Health grant first (still
 * encrypted), then in one transaction deletes the user's pending reset tokens (Better Auth keeps
 * the user id as their value) and the `user` row; every other row cascades. Only after the
 * commit is the grant revoked at Google, best effort (a failure is logged by name only), so a
 * delete that fails never leaves a connection whose grant is dead.
 *
 * Returns the address for the confirmation email, or null when the user was already gone (a
 * second, concurrent delete): nothing was deleted or revoked by this call.
 */
export async function deleteUserAccount(userId: string): Promise<{ email: string } | null> {
  const grant = await readStoredGrant(userId);
  const gone = await db.transaction(async (tx) => {
    await tx.delete(verification).where(eq(verification.value, userId));
    const [row] = await tx.delete(user).where(eq(user.id, userId)).returning({ email: user.email });
    return row ?? null;
  });
  if (!gone) return null;
  if (grant) await revokeStoredGrant(userId, grant);
  return { email: gone.email };
}
