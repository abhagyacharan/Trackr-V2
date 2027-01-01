import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../env', async (orig) => {
  const real = await orig<typeof import('../env')>();
  return { ...real, env: { GOOGLE_HEALTH_API_URL: 'https://health.test' } };
});

const { GoogleError, readActiveCalories, readHeartRate, readHrv, readSleep } =
  await import('./health-client');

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
  it.each(['MISSING_OAUTH_SCOPE', 'ACCESS_TOKEN_SCOPE_INSUFFICIENT'])(
    '%s in the body → permission_denied',
    async (why) => {
      fetchSpy.mockResolvedValueOnce(json(403, reason(why)));
      expect(await codeOf(readHrv('t', '2026-12-01', '2026-12-02'))).toBe('permission_denied');
    },
  );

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

describe('M8 reads', () => {
  const START = '2027-01-02T10:00:00.123Z';
  const END = '2027-01-02T11:00:00.000Z';
  const pagesOf = async (pages: AsyncIterable<{ dataPoints: unknown[] }>) => {
    const out: unknown[][] = [];
    for await (const p of pages) out.push(p.dataPoints);
    return out;
  };

  it('heart rate: reconcile on the sample instant, 10000 a page, one page at a time', async () => {
    fetchSpy
      .mockResolvedValueOnce(json(200, { dataPoints: [1, 2], nextPageToken: 'p2' }))
      .mockResolvedValueOnce(json(200, { nextPageToken: 'p3' }))
      .mockResolvedValueOnce(json(200, { dataPoints: [3] }));
    const pages = readHeartRate('t', START, END);
    expect((await pages.next()).value).toEqual({ dataPoints: [1, 2] });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(await pagesOf(pages)).toEqual([[], [3]]);
    const urls = fetchSpy.mock.calls.map(([u]) => new URL(String(u)));
    expect(urls[0].origin + urls[0].pathname).toBe(
      'https://health.test/v4/users/me/dataTypes/heart-rate/dataPoints:reconcile',
    );
    expect(Object.fromEntries(urls[0].searchParams)).toEqual({
      filter: `heart_rate.sample_time.physical_time >= "${START}" AND heart_rate.sample_time.physical_time < "${END}"`,
      pageSize: '10000',
    });
    expect(urls.map((u) => u.searchParams.get('pageToken'))).toEqual([null, 'p2', 'p3']);
  });

  it('heart rate: a day at 1 s in default-size pages (60) fits; endless pages do not', async () => {
    let left = 60;
    fetchSpy.mockImplementation(async () =>
      json(200, { dataPoints: [0], ...(--left > 0 ? { nextPageToken: 'n' } : {}) }),
    );
    expect(await pagesOf(readHeartRate('t', START, END))).toHaveLength(60);
    fetchSpy.mockImplementation(async () => json(200, { nextPageToken: 'n' }));
    expect(await codeOf(pagesOf(readHeartRate('t', START, END)))).toBe('parse');
  });

  it('active calories: one rollUp window over the whole range', async () => {
    fetchSpy.mockResolvedValueOnce(json(200, { rollupDataPoints: [] }));
    expect(await readActiveCalories('t', START, END)).toEqual({ rollupDataPoints: [] });
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe(
      'https://health.test/v4/users/me/dataTypes/active-energy-burned/dataPoints:rollUp',
    );
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({
      range: { startTime: START, endTime: END },
      windowSize: '3600s',
    });
    fetchSpy.mockResolvedValueOnce(json(503, {}));
    expect(await codeOf(readActiveCalories('t', START, END))).toBe('google_5xx');
  });
});
