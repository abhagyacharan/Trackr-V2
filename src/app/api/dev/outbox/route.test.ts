import { beforeEach, describe, expect, it, vi } from 'vitest';

const flags = { devOutbox: true };
vi.mock('@/server/env', () => ({ env: {}, features: () => flags }));
vi.mock('@/server/email', async () => {
  const outbox = [
    { to: 'b@example.com', subject: 'Second', text: 'Open https://x.test/b?token=2 now', html: '' },
    {
      to: 'A@example.com',
      subject: 'First',
      text: 'Links: https://x.test/a?token=1&callbackURL=%2Fverify and http://x.test/c',
      html: '',
    },
  ];
  return { getOutbox: () => outbox };
});

const { GET } = await import('./route');

describe('GET /api/dev/outbox', () => {
  beforeEach(() => {
    flags.devOutbox = true;
  });

  it('answers 404 when the dev outbox is off', async () => {
    flags.devOutbox = false;
    const res = await GET(new Request('http://localhost/api/dev/outbox'));
    expect(res.status).toBe(404);
  });

  it('lists emails in outbox order (newest first) with their links', async () => {
    const res = await GET(new Request('http://localhost/api/dev/outbox'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.data.map((m: { subject: string }) => m.subject)).toEqual(['Second', 'First']);
    expect(body.data[1].links).toEqual([
      'https://x.test/a?token=1&callbackURL=%2Fverify',
      'http://x.test/c',
    ]);
    expect(body.data[0]).not.toHaveProperty('html');
  });

  it('filters by ?to= without regard to case', async () => {
    const res = await GET(new Request('http://localhost/api/dev/outbox?to=a%40example.com'));
    const body = await res.json();
    expect(body.data).toHaveLength(1);
    expect(body.data[0].subject).toBe('First');
  });
});
