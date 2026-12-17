import { describe, expect, it } from 'vitest';
import { grantsOf, HEART_SCOPE, SLEEP_SCOPE } from './scopes';

const ACTIVITY = 'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly';

describe('grantsOf', () => {
  it('is false for both on an empty or activity-only list', () => {
    expect(grantsOf('')).toEqual({ sleep: false, heart: false });
    expect(grantsOf(ACTIVITY)).toEqual({ sleep: false, heart: false });
  });

  it('finds each scope in a space-separated list, in any order', () => {
    expect(grantsOf(`openid ${ACTIVITY} ${SLEEP_SCOPE}`)).toEqual({ sleep: true, heart: false });
    expect(grantsOf(`${HEART_SCOPE} ${ACTIVITY}`)).toEqual({ sleep: false, heart: true });
    expect(grantsOf(`${SLEEP_SCOPE}  ${HEART_SCOPE}\n${ACTIVITY}`)).toEqual({
      sleep: true,
      heart: true,
    });
  });

  it('matches whole scopes only', () => {
    expect(grantsOf(`${SLEEP_SCOPE}x ${HEART_SCOPE.slice(0, -1)}`)).toEqual({
      sleep: false,
      heart: false,
    });
    expect(grantsOf('googlehealth.sleep.readonly')).toEqual({ sleep: false, heart: false });
  });

  it('uses the full scope URLs', () => {
    expect(SLEEP_SCOPE).toBe('https://www.googleapis.com/auth/googlehealth.sleep.readonly');
    expect(HEART_SCOPE).toBe(
      'https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly',
    );
  });
});
