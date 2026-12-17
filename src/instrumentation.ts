/**
 * Runs once when the server starts. Reading `env` here makes a bad environment stop the
 * server at start with a readable list (and logs which optional features are on), instead of
 * failing on the first request. `next build` never calls this, so the build needs no secrets.
 * In the Node runtime it also starts the 60 s job tick (Fitbit sync), unless DISABLE_JOBS=1 or
 * the Health API is off.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { env, features } = await import('@/server/env');
  void env.DATABASE_URL;

  if (env.DISABLE_JOBS === '1' || !features(env).health) {
    console.log(
      `[jobs] tick off (${env.DISABLE_JOBS === '1' ? 'DISABLE_JOBS=1' : 'Health API off'})`,
    );
    return;
  }
  const { startJobs, TICK_MS } = await import('@/server/jobs/tick');
  if (startJobs()) console.log(`[jobs] tick on (every ${TICK_MS / 1000} s)`);
}
