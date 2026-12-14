import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const env: { RESEND_API_KEY?: string; EMAIL_FROM?: string } = {};
vi.mock('../env', () => ({ env }));

const { clearOutbox, getOutbox, sendEmail } = await import('./index');

const mail = (n: number) => ({
  to: `person${n}@example.com`,
  subject: `Subject ${n}`,
  text: `Body ${n} https://trackr.example.com/x?token=${n}`,
  html: `<p>Body ${n}</p>`,
});

describe('sendEmail without Resend (outbox)', () => {
  beforeEach(() => {
    delete env.RESEND_API_KEY;
    delete env.EMAIL_FROM;
    clearOutbox();
  });

  it('keeps emails newest first and clears them', async () => {
    await sendEmail(mail(1));
    await sendEmail(mail(2));
    const box = getOutbox();
    expect(box.map((m) => m.subject)).toEqual(['Subject 2', 'Subject 1']);
    expect(box[0]).toMatchObject(mail(2));
    clearOutbox();
    expect(getOutbox()).toEqual([]);
  });

  it('shares one outbox through globalThis', async () => {
    await sendEmail(mail(3));
    const shared = (globalThis as { __trackrOutbox?: unknown[] }).__trackrOutbox;
    expect(shared).toHaveLength(1);
  });

  it('never logs the address', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await sendEmail(mail(4));
    expect(JSON.stringify([log.mock.calls, warn.mock.calls])).not.toContain('@example.com');
    log.mockRestore();
    warn.mockRestore();
  });
});

describe('sendEmail with Resend', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    env.RESEND_API_KEY = 're_test';
    env.EMAIL_FROM = 'Trackr <no-reply@example.com>';
    clearOutbox();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('posts to Resend and logs only the subject', async () => {
    fetchMock.mockResolvedValue(new Response('{"id":"1"}', { status: 200 }));
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    await sendEmail(mail(5));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/emails');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer re_test');
    expect(JSON.parse(String(init.body))).toMatchObject({
      from: 'Trackr <no-reply@example.com>',
      to: ['person5@example.com'],
      subject: 'Subject 5',
    });
    expect(getOutbox()).toEqual([]);
    expect(JSON.stringify(log.mock.calls)).not.toContain('person5@');
    log.mockRestore();
  });

  it('throws without the address when Resend refuses', async () => {
    fetchMock.mockResolvedValue(new Response('bad person6@example.com', { status: 422 }));
    await expect(sendEmail(mail(6))).rejects.toThrow(/status 422/);
    await expect(sendEmail(mail(6))).rejects.not.toThrow(/person6/);
  });

  it('needs EMAIL_FROM', async () => {
    delete env.EMAIL_FROM;
    await expect(sendEmail(mail(7))).rejects.toThrow(/EMAIL_FROM/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
