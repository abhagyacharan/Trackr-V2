import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

const fakeEnv: Record<string, string | undefined> = {
  BETTER_AUTH_URL: 'http://localhost:3000/',
  GOOGLE_HEALTH_CLIENT_ID: 'client-id',
  GOOGLE_HEALTH_CLIENT_SECRET: 'client-secret',
};
vi.mock('../env', async (orig) => {
  const real = await orig<typeof import('../env')>();
  return { ...real, env: fakeEnv };
});

const {
  CONNECT_SCOPES,
  HEALTH_SCOPE,
  clearPendingCookie,
  createAuthRequest,
  hasScope,
  pendingCookie,
  readPendingCookie,
  redirectUri,
  sameState,
} = await import('./oauth');

const withCookie = (cookie: string) =>
  new Request('http://localhost:3000/api/google/callback', { headers: { cookie } });

describe('createAuthRequest', () => {
  it('builds Google’s consent URL with the three scopes, PKCE S256 and offline consent', () => {
    const { url, pending } = createAuthRequest('user-1');
    const u = new URL(url);
    expect(u.origin + u.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(Object.fromEntries(u.searchParams)).toEqual({
      client_id: 'client-id',
      redirect_uri: 'http://localhost:3000/api/google/callback',
      response_type: 'code',
      scope: CONNECT_SCOPES.join(' '),
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'false',
      state: pending.state,
      code_challenge: createHash('sha256').update(pending.verifier).digest('base64url'),
      code_challenge_method: 'S256',
    });
    expect(pending.userId).toBe('user-1');
    expect(pending.verifier).toMatch(/^[A-Za-z0-9_-]{43,128}$/);
    expect(createAuthRequest('user-1').pending.state).not.toBe(pending.state);
  });

  it('asks for activity, sleep and health metrics, and nothing else', () => {
    expect(HEALTH_SCOPE).toBe(
      'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly',
    );
    expect(CONNECT_SCOPES).toEqual([
      'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly',
      'https://www.googleapis.com/auth/googlehealth.sleep.readonly',
      'https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly',
    ]);
    expect(redirectUri()).toBe('http://localhost:3000/api/google/callback');
  });
});

describe('pending cookie', () => {
  it('round-trips and carries the flags (Secure only on https)', () => {
    const p = { state: 's'.repeat(32), verifier: 'v'.repeat(64), userId: 'user-1' };
    const set = pendingCookie(p);
    expect(set).toMatch(
      /^trackr_google_oauth=[A-Za-z0-9_-]+; Path=\/api\/google; Max-Age=600; HttpOnly; SameSite=Lax$/,
    );
    expect(readPendingCookie(withCookie(`a=1; ${set.split(';')[0]}; b=2`))).toEqual(p);
    expect(clearPendingCookie()).toBe(
      'trackr_google_oauth=; Path=/api/google; Max-Age=0; HttpOnly; SameSite=Lax',
    );

    fakeEnv.BETTER_AUTH_URL = 'https://trackr.example';
    try {
      expect(pendingCookie(p)).toMatch(/; Secure$/);
      expect(clearPendingCookie()).toMatch(/; Secure$/);
    } finally {
      fakeEnv.BETTER_AUTH_URL = 'http://localhost:3000/';
    }
  });

  it('reads a missing or damaged cookie as null', () => {
    expect(readPendingCookie(withCookie(''))).toBeNull();
    expect(readPendingCookie(withCookie('trackr_google_oauth=not-json'))).toBeNull();
    const short = Buffer.from(JSON.stringify(['s', 'short', 'u'])).toString('base64url');
    expect(readPendingCookie(withCookie(`trackr_google_oauth=${short}`))).toBeNull();
  });
});

describe('helpers', () => {
  it('hasScope needs the exact scope among those granted', () => {
    expect(hasScope(`openid ${HEALTH_SCOPE}`)).toBe(true);
    expect(hasScope(HEALTH_SCOPE)).toBe(true);
    expect(hasScope('')).toBe(false);
    expect(hasScope(`${HEALTH_SCOPE}x`)).toBe(false);
  });

  it('sameState compares exactly', () => {
    expect(sameState('abc', 'abc')).toBe(true);
    expect(sameState('abc', 'abd')).toBe(false);
    expect(sameState('abc', 'abcd')).toBe(false);
  });
});
