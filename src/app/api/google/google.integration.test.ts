import { createHash } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import {
  callCallback,
  callConnect,
  captureConsole,
  connectFlow,
  FAKE_CLIENT_ID,
  fakeRowCount,
  pendingFrom,
  SECRET_PATTERNS,
  withFakeGoogle,
} from '../../../../tests/fake-google/kit';

// GET /api/google/connect and /api/google/callback against the fake Google (spec m3-activity §2).
const { fake, stop } = await withFakeGoogle();
const logs = captureConsole();

const { eq } = await import('drizzle-orm');
const { db } = await import('@/server/db');
const { activityDay, googleConnection, healthDay } = await import('@/server/db/schema');
const { decryptToken } = await import('@/server/google/token-cipher');
const { syncUser } = await import('@/server/google/sync');
const { appUrl, cleanup } = await import('../../../../tests/setup/auth-kit');
const { addWorkoutWithHeart, makeUser, workoutCounts } =
  await import('../../../../tests/setup/lift-kit');
const { CONNECT_SCOPES, HEALTH_SCOPE } = await import('@/server/google/oauth');
const { HEART_SCOPE, SLEEP_SCOPE } = await import('@/modules/activity/scopes');
const { getGoogleConnection } = await import('@/server/data/activity');

const userIds: string[] = [];
const ips: string[] = [];
afterAll(async () => {
  logs.restore();
  await cleanup(userIds, ips);
  await stop();
});
const user = () => makeUser(ips, userIds);

const connectionOf = async (userId: string) =>
  (await db.select().from(googleConnection).where(eq(googleConnection.userId, userId)))[0];
const daysOf = (userId: string) =>
  db.select().from(activityDay).where(eq(activityDay.userId, userId));
const healthOf = (userId: string) =>
  db.select().from(healthDay).where(eq(healthDay.userId, userId));
const count = <T>(rows: T[], pick: (r: T) => unknown) => rows.filter((r) => pick(r) != null).length;

describe('GET /api/google/connect', () => {
  it('sends a signed-out visitor to sign-in', async () => {
    const res = await callConnect(null);
    expect(res.status).toBe(302);
    expect(new URL(res.headers.get('location')!).pathname).toBe('/signin');
  });

  it('redirects to consent with the three scopes, PKCE S256, offline and prompt=consent', async () => {
    const u = await user();
    const res = await callConnect(u);
    expect(res.status).toBe(302);
    const url = new URL(res.headers.get('location')!);
    expect(url.origin + url.pathname).toBe(`${fake.url}/o/oauth2/v2/auth`);
    const p = url.searchParams;
    expect(p.get('client_id')).toBe(FAKE_CLIENT_ID);
    expect(p.get('redirect_uri')).toBe(`${appUrl()}/api/google/callback`);
    expect(p.get('response_type')).toBe('code');
    expect(p.get('scope')).toBe(`${HEALTH_SCOPE} ${SLEEP_SCOPE} ${HEART_SCOPE}`);
    expect(CONNECT_SCOPES.join(' ')).toBe(p.get('scope'));
    expect(p.get('access_type')).toBe('offline');
    expect(p.get('prompt')).toBe('consent');
    expect(p.get('include_granted_scopes')).toBe('false');
    expect(p.get('code_challenge_method')).toBe('S256');
    expect(p.get('state')!.length).toBeGreaterThanOrEqual(32);

    const setCookie = res.headers.getSetCookie().find((c) => c.startsWith('trackr_google_oauth='))!;
    expect(setCookie).toMatch(/; Path=\/api\/google(;|$)/);
    expect(setCookie).toMatch(/; Max-Age=600(;|$)/);
    expect(setCookie).toMatch(/; HttpOnly(;|$)/);
    expect(setCookie).toMatch(/; SameSite=Lax(;|$)/);
    expect(setCookie).not.toMatch(/Secure/); // http in tests; Secure on https
    // The cookie holds the verifier whose S256 is the challenge (the state is not the verifier).
    const [state, verifier] = JSON.parse(
      Buffer.from(pendingFrom(res).split('=')[1], 'base64url').toString('utf8'),
    ) as string[];
    expect(state).toBe(p.get('state'));
    expect(createHash('sha256').update(verifier).digest('base64url')).toBe(p.get('code_challenge'));
  });

  it('allows 10 a hour per user, then answers /activity?error=failed', async () => {
    const u = await user();
    for (let i = 0; i < 10; i++)
      expect((await callConnect(u)).headers.get('location')).toMatch(fake.url);
    const res = await callConnect(u);
    expect(new URL(res.headers.get('location')!).search).toBe('?error=failed');
    expect(res.headers.getSetCookie()).toEqual([]);
  });
});

describe('GET /api/google/callback', () => {
  it('connects: stores encrypted tokens, status active, then the first sync fills 30 days', async () => {
    fake.reset();
    fake.control.clientId = FAKE_CLIENT_ID;
    const u = await user();
    const { location, callback } = await connectFlow(u);
    expect(location).toBe('/activity?connected=1');
    expect(callback.headers.getSetCookie().join()).toMatch(
      /trackr_google_oauth=; Path=\/api\/google; Max-Age=0/,
    );

    const row = await connectionOf(u.userId);
    expect(row).toMatchObject({
      status: 'active',
      healthUserId: 'fake-health-user-1',
      scopes: `${HEALTH_SCOPE} ${SLEEP_SCOPE} ${HEART_SCOPE}`,
      lastSyncedAt: null,
      googleEmail: null,
      lastError: null,
    });
    // Tokens are ciphertext; they decrypt only for this user.
    expect(row.refreshTokenEnc.includes(Buffer.from('fake-refresh-'))).toBe(false);
    expect(decryptToken(row.refreshTokenEnc, u.userId)).toBe(fake.refreshTokens().at(-1));
    expect(row.refreshExpiresAt!.getTime() - Date.now()).toBeGreaterThan(604_700_000);
    // The browser's ?connected=1 POST does the first sync; the tick waits 5 minutes.
    expect(row.claimedUntil).toBeNull();
    expect(row.nextSyncAt.getTime()).toBeGreaterThan(Date.now() + 4 * 60_000);
    expect(row.nextSyncAt.getTime()).toBeLessThanOrEqual(Date.now() + 5 * 60_000);

    const result = await syncUser(u.userId);
    expect(result.status).toBe('active');
    expect(result.error).toBeNull();
    expect((await daysOf(u.userId)).length).toBe(fakeRowCount());
    expect((await healthOf(u.userId)).length).toBeGreaterThan(0);
    expect((await getGoogleConnection(u.userId)).grants).toEqual({ sleep: true, heart: true });
  });

  it.each([
    [['sleep', 'heart'], HEALTH_SCOPE, { sleep: false, heart: false }],
    [['sleep'], `${HEALTH_SCOPE} ${HEART_SCOPE}`, { sleep: false, heart: true }],
    [['heart'], `${HEALTH_SCOPE} ${SLEEP_SCOPE}`, { sleep: true, heart: false }],
  ] as const)(
    'connects with %j unticked: only the activity scope is required; the grants say what is left',
    async (withhold, scopes, grants) => {
      const u = await user();
      fake.control.withhold = [...withhold];
      try {
        expect((await connectFlow(u)).location).toBe('/activity?connected=1');
      } finally {
        fake.control.withhold = [];
      }
      expect((await connectionOf(u.userId)).scopes).toBe(scopes);
      expect((await getGoogleConnection(u.userId)).grants).toEqual(grants);
    },
  );

  it('answers ?error=state for a changed state, a missing cookie or another user’s cookie', async () => {
    const a = await user();
    const b = await user();
    expect(
      (await connectFlow(a, { tamper: (u) => u.searchParams.set('state', 'forged-state') }))
        .location,
    ).toBe('/activity?error=state');
    expect((await connectFlow(a, { cookie: () => '' })).location).toBe('/activity?error=state');
    // B carries A's pending cookie (e.g. a link planted by A): refused.
    const aConnect = await callConnect(a);
    const consent = await fetch(aConnect.headers.get('location')!, { redirect: 'manual' });
    const res = await callCallback(
      consent.headers.get('location')!,
      `${b.cookie}; ${pendingFrom(aConnect)}`,
      b.ip,
    );
    expect(new URL(res.headers.get('location')!).search).toBe('?error=state');
    expect(res.headers.getSetCookie().join()).toMatch(/Max-Age=0/);
    expect(await connectionOf(a.userId)).toBeUndefined();
    expect(await connectionOf(b.userId)).toBeUndefined();
  });

  it('answers ?error=denied when the user says no at Google', async () => {
    const u = await user();
    fake.control.consent = 'deny';
    try {
      expect((await connectFlow(u)).location).toBe('/activity?error=denied');
    } finally {
      fake.control.consent = 'approve';
    }
    expect(await connectionOf(u.userId)).toBeUndefined();
  });

  it('answers ?error=scope when the activity scope was not granted, and revokes', async () => {
    const u = await user();
    fake.control.grantScope = 'openid';
    try {
      expect((await connectFlow(u)).location).toBe('/activity?error=scope');
    } finally {
      fake.control.grantScope = null;
    }
    expect(await connectionOf(u.userId)).toBeUndefined();
    expect(fake.isRevoked(fake.refreshTokens().at(-1)!)).toBe(true);
  });

  it('ACCOUNT_NOT_LINKED: ?error=no_fitbit, nothing stored, the token revoked', async () => {
    const u = await user();
    fake.control.linked = false;
    try {
      expect((await connectFlow(u)).location).toBe('/activity?error=no_fitbit');
    } finally {
      fake.control.linked = true;
    }
    expect(await connectionOf(u.userId)).toBeUndefined();
    expect(await daysOf(u.userId)).toEqual([]);
    expect(fake.isRevoked(fake.refreshTokens().at(-1)!)).toBe(true);
  });

  it('answers ?error=failed when the code exchange fails (wrong client)', async () => {
    const u = await user();
    fake.control.clientId = 'someone-else';
    try {
      expect((await connectFlow(u)).location).toBe('/activity?error=failed');
    } finally {
      fake.control.clientId = FAKE_CLIENT_ID;
    }
    expect(await connectionOf(u.userId)).toBeUndefined();
  });

  it('a code replayed with another verifier is refused (PKCE)', async () => {
    const u = await user();
    const first = await callConnect(u);
    const second = await callConnect(u);
    const consent = await fetch(first.headers.get('location')!, { redirect: 'manual' });
    const back = new URL(consent.headers.get('location')!);
    // The second attempt's cookie: its state differs, so swap the state too; the verifier is wrong.
    const [state2] = JSON.parse(
      Buffer.from(pendingFrom(second).split('=')[1], 'base64url').toString('utf8'),
    ) as string[];
    back.searchParams.set('state', state2);
    const res = await callCallback(back.toString(), `${u.cookie}; ${pendingFrom(second)}`, u.ip);
    expect(new URL(res.headers.get('location')!).search).toBe('?error=failed');
    expect(await connectionOf(u.userId)).toBeUndefined();
  });

  it('a reconnect with the same account keeps the days; another account deletes them first', async () => {
    const u = await user();
    expect((await connectFlow(u)).location).toBe('/activity?connected=1');
    await syncUser(u.userId);
    const before = await connectionOf(u.userId);
    expect(before.lastSyncedAt).not.toBeNull();
    expect((await daysOf(u.userId)).length).toBe(fakeRowCount());
    const health = await healthOf(u.userId);
    expect(health.length).toBeGreaterThan(0);
    await addWorkoutWithHeart(u.userId);

    // Same account again: days, sleep and heart, and last sync stay.
    expect((await connectFlow(u)).location).toBe('/activity?connected=1');
    expect((await connectionOf(u.userId)).lastSyncedAt).toEqual(before.lastSyncedAt);
    expect((await daysOf(u.userId)).length).toBe(fakeRowCount());
    expect(await healthOf(u.userId)).toEqual(health);
    expect(await workoutCounts(u.userId)).toEqual({ workouts: 1, hearts: 1 });
    const sameAccountGrant = fake.refreshTokens().at(-1)!;

    // Another Google account: the old days go, the old grant is revoked, a 30-day sync follows.
    fake.control.healthUserId = 'fake-health-user-2';
    try {
      expect((await connectFlow(u)).location).toBe('/activity?connected=1');
    } finally {
      fake.control.healthUserId = 'fake-health-user-1';
    }
    const after = await connectionOf(u.userId);
    expect(after).toMatchObject({ healthUserId: 'fake-health-user-2', lastSyncedAt: null });
    expect(await daysOf(u.userId)).toEqual([]);
    expect(await healthOf(u.userId)).toEqual([]);
    expect(await workoutCounts(u.userId)).toEqual({ workouts: 1, hearts: 0 });
    expect(fake.isRevoked(sameAccountGrant)).toBe(true);
    expect(fake.isRevoked(fake.refreshTokens().at(-1)!)).toBe(false);

    const calls = fake.calls.length;
    await syncUser(u.userId);
    expect(fake.calls.slice(calls).filter((c) => c.type).length).toBe(12);
    expect((await daysOf(u.userId)).length).toBe(fakeRowCount('fake-health-user-2'));
  });

  it('the same account re-consenting without sleep: sleep goes, heart and activity stay', async () => {
    const u = await user();
    expect((await connectFlow(u)).location).toBe('/activity?connected=1');
    await syncUser(u.userId);
    const before = await healthOf(u.userId);
    expect(count(before, (r) => r.sleepMin)).toBeGreaterThan(0);
    const hearts = count(before, (r) => r.restingHr);
    expect(hearts).toBeGreaterThan(0);
    await addWorkoutWithHeart(u.userId);

    // "Allow" later re-runs connect: here the person unticks sleep this time.
    fake.control.withhold = ['sleep'];
    try {
      expect((await connectFlow(u)).location).toBe('/activity?connected=1');
    } finally {
      fake.control.withhold = [];
    }
    const after = await healthOf(u.userId);
    expect(count(after, (r) => r.sleepMin)).toBe(0);
    expect(count(after, (r) => r.sleepStart)).toBe(0);
    expect(count(after, (r) => r.restingHr)).toBe(hearts);
    expect(await workoutCounts(u.userId)).toEqual({ workouts: 1, hearts: 1 });
    expect((await daysOf(u.userId)).length).toBe(fakeRowCount());
    expect((await getGoogleConnection(u.userId)).grants).toEqual({ sleep: false, heart: true });

    // "Allow" brings it back: a newly granted group makes the next sync fetch 30 days.
    const lastSync = (await connectionOf(u.userId)).lastSyncedAt;
    expect(lastSync).not.toBeNull();
    expect((await connectFlow(u)).location).toBe('/activity?connected=1');
    expect((await connectionOf(u.userId)).lastSyncedAt).toBeNull();
    await syncUser(u.userId);
    expect(count(await healthOf(u.userId), (r) => r.sleepMin)).toBe(
      count(before, (r) => r.sleepMin),
    );
  });

  it('the same account re-consenting without heart: workout heart rate goes, workouts stay', async () => {
    const u = await user();
    expect((await connectFlow(u)).location).toBe('/activity?connected=1');
    await addWorkoutWithHeart(u.userId);
    fake.control.withhold = ['heart'];
    try {
      expect((await connectFlow(u)).location).toBe('/activity?connected=1');
    } finally {
      fake.control.withhold = [];
    }
    expect((await getGoogleConnection(u.userId)).grants).toEqual({ sleep: true, heart: false });
    expect(await workoutCounts(u.userId)).toEqual({ workouts: 1, hearts: 0 });
  });

  it('a failed Reconnect of the stored account never revokes: the connection still syncs', async () => {
    const u = await user();
    expect((await connectFlow(u)).location).toBe('/activity?connected=1');
    const stored = fake.refreshTokens().at(-1)!;
    expect((await syncUser(u.userId)).error).toBeNull();
    const before = await connectionOf(u.userId);

    // Reconnect with the scope unticked: ?error=scope, nothing revoked, nothing changed.
    fake.control.grantScope = 'openid';
    try {
      expect((await connectFlow(u)).location).toBe('/activity?error=scope');
    } finally {
      fake.control.grantScope = null;
    }
    // Reconnect with an account that has no Fitbit: identity unknown, so nothing revoked either.
    fake.control.linked = false;
    try {
      expect((await connectFlow(u)).location).toBe('/activity?error=no_fitbit');
    } finally {
      fake.control.linked = true;
    }
    expect(fake.isRevoked(stored)).toBe(false);
    const after = await connectionOf(u.userId);
    expect(after.refreshTokenEnc.equals(before.refreshTokenEnc)).toBe(true);
    expect(after.status).toBe('active');

    // The stored grant still works, through a refresh too.
    await db
      .update(googleConnection)
      .set({ accessExpiresAt: new Date(Date.now() - 1000) })
      .where(eq(googleConnection.userId, u.userId));
    expect(await syncUser(u.userId)).toMatchObject({ status: 'active', error: null });
  });

  it('a signed-out callback goes to sign-in and stores nothing', async () => {
    const res = await callCallback(
      `${appUrl()}/api/google/callback?code=x&state=y`,
      '',
      '10.1.1.1',
    );
    expect(new URL(res.headers.get('location')!).pathname).toBe('/signin');
  });

  it('never logs a token, a code or an email', () => {
    // The spy did see the app's lines (the env summary, the failed exchange above).
    expect(logs.lines.some((l) => l.startsWith('[env]'))).toBe(true);
    expect(logs.lines.some((l) => l.startsWith('[google] code exchange failed'))).toBe(true);
    const leaks = logs.lines.filter((l) => SECRET_PATTERNS.some((p) => p.test(l)));
    expect(leaks).toEqual([]);
  });
});
