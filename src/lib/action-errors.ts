// The user-facing errors a guarded server action can return besides its own (client-safe, so
// components can recognise them; src/server/actions/guarded.ts returns them).
export const GUARD_ERRORS = {
  unauthenticated: 'Sign in to carry on.',
  invalidInput: 'Check the details and try again.',
  failed: 'Something went wrong. Try again.',
  rateLimited: 'That was a lot at once. Wait a minute and try again.',
} as const;
