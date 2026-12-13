import { unstable_rethrow } from 'next/navigation';
import type { z } from 'zod';
import { getUser } from '../auth/session';

export type Result<T> = { ok: true; data: T } | { ok: false; error: string };

/** Error strings a guarded action can return besides its own. */
export const GUARD_ERRORS = {
  unauthenticated: 'Sign in to carry on.',
  invalidInput: 'Check the details and try again.',
  failed: 'Something went wrong. Try again.',
} as const;

/** Throw from an action body to return `{ ok: false, error: message }` (copy for the user). */
export class ActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ActionError';
  }
}

/**
 * Wraps a server action: requires a session, parses the input with Zod, and calls `fn` with
 * the signed-in `userId` (never an id from the client). Always resolves to a Result.
 */
export function guarded<S extends z.ZodType, T>(
  schema: S,
  fn: (args: { userId: string; input: z.output<S> }) => Promise<T>,
): (input: z.input<S>) => Promise<Result<T>> {
  return async (input) => {
    const user = await getUser();
    if (!user) return { ok: false, error: GUARD_ERRORS.unauthenticated };

    const parsed = schema.safeParse(input);
    if (!parsed.success) return { ok: false, error: GUARD_ERRORS.invalidInput };

    try {
      return { ok: true, data: await fn({ userId: user.id, input: parsed.data }) };
    } catch (err) {
      // Next uses thrown errors for redirect(), notFound() and dynamic rendering; let them through.
      unstable_rethrow(err);
      if (err instanceof ActionError) return { ok: false, error: err.message };
      console.error('[action] failed:', err instanceof Error ? err.name : 'unknown error');
      return { ok: false, error: GUARD_ERRORS.failed };
    }
  };
}
