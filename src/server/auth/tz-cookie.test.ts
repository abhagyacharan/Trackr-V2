import { describe, expect, it } from 'vitest';
import { timeZoneFromHeaders } from './tz-cookie';

const withCookie = (cookie: string) => new Headers({ cookie });

describe('timeZoneFromHeaders', () => {
  it('reads a valid zone, raw or URL-encoded', () => {
    expect(timeZoneFromHeaders(withCookie('trackr_tz=Europe/London'))).toBe('Europe/London');
    expect(timeZoneFromHeaders(withCookie('a=1; trackr_tz=Asia%2FKolkata; b=2'))).toBe(
      'Asia/Kolkata',
    );
  });

  it('falls back to UTC when missing or invalid', () => {
    expect(timeZoneFromHeaders(undefined)).toBe('UTC');
    expect(timeZoneFromHeaders(new Headers())).toBe('UTC');
    expect(timeZoneFromHeaders(withCookie('other=1'))).toBe('UTC');
    expect(timeZoneFromHeaders(withCookie('trackr_tz=Mars/Olympus'))).toBe('UTC');
    expect(timeZoneFromHeaders(withCookie('trackr_tz=%E0%A4%A'))).toBe('UTC');
  });
});
