import type { BetterAuthPlugin } from 'better-auth';
import { createAuthMiddleware, isAPIError } from 'better-auth/api';
import { setSessionCookie } from 'better-auth/cookies';

/**
 * Better Auth 1.7 resets a password (and, with `revokeSessionsOnPasswordReset`, signs out every
 * session) but leaves the browser signed out. The spec wants "saving a new password signs out
 * every other session and signs this one in", so after a successful `/reset-password` this
 * plugin starts a fresh session for the user the token belonged to.
 *
 * The token is consumed by the endpoint, so the user id is read from it in a before hook and
 * handed to the after hook through the per-request auth context object (the same object in
 * both hooks of one dispatch).
 */
const pending = new WeakMap<object, string>();

const isReset = (ctx: { path?: string }) => ctx.path === '/reset-password';

export const signInAfterReset = () =>
  ({
    id: 'trackr-sign-in-after-reset',
    hooks: {
      before: [
        {
          matcher: isReset,
          handler: createAuthMiddleware(async (ctx) => {
            const body = ctx.body as { token?: unknown } | undefined;
            const query = ctx.query as { token?: unknown } | undefined;
            const token = body?.token ?? query?.token;
            if (typeof token !== 'string' || token.length === 0) return;
            const row = await ctx.context.internalAdapter.findVerificationValue(
              `reset-password:${token}`,
            );
            if (row && row.expiresAt > new Date()) pending.set(ctx.context, row.value);
          }),
        },
      ],
      after: [
        {
          matcher: isReset,
          handler: createAuthMiddleware(async (ctx) => {
            const userId = pending.get(ctx.context);
            pending.delete(ctx.context);
            const returned = ctx.context.returned;
            if (!userId || isAPIError(returned) || returned instanceof Response) return;
            if ((returned as { status?: unknown } | undefined)?.status !== true) return;

            const user = await ctx.context.internalAdapter.findUserById(userId);
            if (!user) return;
            const session = await ctx.context.internalAdapter.createSession(userId);
            if (!session) return;
            await setSessionCookie(ctx, { session, user });
          }),
        },
      ],
    },
  }) satisfies BetterAuthPlugin;
