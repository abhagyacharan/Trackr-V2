import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../env', async (orig) => {
  const real = await orig<typeof import('../env')>();
  return { ...real, env: { GOOGLE_HEALTH_API_URL: 'https://health.test' } };
});

const { GoogleError, readHrv, readSleep } = await import('./health-client');

// How a 403 on an M6 read is told apart (spec m6-sleep-heart §3): only a missing scope is a
// withdrawal; any other refusal keeps the scope.

const fetchSpy = vi.spyOn(globalThis, 'fetch');
afterEach(() => fetchSpy.mockReset());

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });

const reason = (r: string) => ({
  error: { code: 403, status: 'PERMISSION_DENIED', details: [{ reason: r }] },
});

const codeOf = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'none';
  } catch (err) {
    return err instanceof GoogleError ? err.code : 'other';
  }
};

describe('M6 reads: 403', () => {
  it('ACCESS_TOKEN_SCOPE_INSUFFICIENT in the body → permission_denied', async () => {
    fetchSpy.mockResolvedValueOnce(json(403, reason('ACCESS_TOKEN_SCOPE_INSUFFICIENT')));
    expect(await codeOf(readHrv('t', '2026-12-01', '2026-12-02'))).toBe('permission_denied');
  });

  it('WWW-Authenticate error="insufficient_scope" → permission_denied', async () => {
    fetchSpy.mockResolvedValueOnce(
      json(
        403,
        {},
        { 'www-authenticate': 'Bearer realm="x", error="insufficient_scope", scope="s"' },
      ),
    );
    expect(await codeOf(readSleep('t', '2026-12-01', '2026-12-02'))).toBe('permission_denied');
  });

  it('any other 403 (SERVICE_DISABLED, no body) → forbidden', async () => {
    fetchSpy.mockResolvedValueOnce(json(403, reason('SERVICE_DISABLED')));
    expect(await codeOf(readHrv('t', '2026-12-01', '2026-12-02'))).toBe('forbidden');
    fetchSpy.mockResolvedValueOnce(new Response('', { status: 403 }));
    expect(await codeOf(readHrv('t', '2026-12-01', '2026-12-02'))).toBe('forbidden');
  });

  it('reads sleep with reconcile, page size 25, the civil end time, and follows pages', async () => {
    fetchSpy
      .mockResolvedValueOnce(json(200, { dataPoints: [1], nextPageToken: 'p2' }))
      .mockResolvedValueOnce(json(200, { dataPoints: [2] }));
    expect(await readSleep('t', '2026-12-01', '2026-12-15')).toEqual({ dataPoints: [1, 2] });
    const urls = fetchSpy.mock.calls.map(([u]) => new URL(String(u)));
    expect(urls[0].origin + urls[0].pathname).toBe(
      'https://health.test/v4/users/me/dataTypes/sleep/dataPoints:reconcile',
    );
    expect(Object.fromEntries(urls[0].searchParams)).toEqual({
      filter:
        'sleep.interval.civil_end_time >= "2026-12-01" AND sleep.interval.civil_end_time < "2026-12-15"',
      pageSize: '25',
    });
    expect(urls[1].searchParams.get('pageToken')).toBe('p2');
  });
});
