/**
 * Runs once when the server starts. Reading `env` here makes a bad environment stop the
 * server at start with a readable list (and logs which optional features are on), instead of
 * failing on the first request. `next build` never calls this, so the build needs no secrets.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { env } = await import('@/server/env');
  void env.DATABASE_URL;
}
