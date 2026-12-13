import { createAuthClient } from 'better-auth/react';

/**
 * Better Auth's browser client, same origin (`/api/auth`). Methods the auth screens use:
 * `signUp.email`, `signIn.email`, `signIn.social({ provider: 'google', callbackURL })`,
 * `requestPasswordReset({ email })`, `resetPassword({ newPassword, token })`,
 * `sendVerificationEmail({ email })`, `signOut()`, `useSession()`.
 * Map failures with `toAuthError` from `@/lib/auth-errors`.
 */
export const authClient = createAuthClient();

export const {
  signUp,
  signIn,
  signOut,
  useSession,
  requestPasswordReset,
  resetPassword,
  sendVerificationEmail,
} = authClient;
