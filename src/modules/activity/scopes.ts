import type { HealthGrants } from './types';

// The optional Health API scopes of M6 (spec m6-sleep-heart §1). Client-safe: 3a and 4f read
// the grants from them. The required activity scope stays in src/server/google/oauth.ts.

export const SLEEP_SCOPE = 'https://www.googleapis.com/auth/googlehealth.sleep.readonly';

export const HEART_SCOPE =
  'https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly';

/** Which optional scopes a space-separated granted list holds (exact match per scope). */
export function grantsOf(scopes: string): HealthGrants {
  const granted = new Set(scopes.split(/\s+/).filter(Boolean));
  return { sleep: granted.has(SLEEP_SCOPE), heart: granted.has(HEART_SCOPE) };
}
