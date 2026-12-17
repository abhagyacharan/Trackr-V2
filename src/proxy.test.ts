import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { config, proxy } from './proxy';

const req = (path: string, signedIn: boolean) =>
  new NextRequest(new URL(path, 'http://localhost:3000'), {
    headers: signedIn ? { cookie: 'better-auth.session_token=abc.def' } : {},
  });

describe('proxy and the legal pages', () => {
  it('does not match /privacy or /terms, so they are never redirected', () => {
    for (const m of config.matcher) {
      expect(m).not.toMatch(/^\/(privacy|terms)/);
      expect(m).not.toMatch(/^\/:path\*|\(\.\*\)/);
    }
  });

  it.each(['/privacy', '/terms'])('%s passes through signed out and signed in', (path) => {
    for (const signedIn of [false, true]) {
      const res = proxy(req(path, signedIn));
      expect(res.status, `signed in: ${signedIn}`).toBe(200);
      expect(res.headers.get('location')).toBeNull();
    }
  });

  it('still redirects a signed-in visit to / (the cookie is read)', () => {
    const res = proxy(req('/', true));
    expect(res.status).toBe(302);
    expect(new URL(res.headers.get('location')!).pathname).toBe('/today');
  });
});
