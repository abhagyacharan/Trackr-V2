import { describe, expect, it } from 'vitest';
import { EnvError, features, parseEnv } from './env';

const good = {
  DATABASE_URL: 'postgres://u:p@127.0.0.1:5434/db',
  BETTER_AUTH_SECRET: 'x'.repeat(32),
  BETTER_AUTH_URL: 'http://localhost:3000',
};

const prod = {
  ...good,
  BETTER_AUTH_URL: 'https://trackr.example.com',
  RESEND_API_KEY: 're_x',
  EMAIL_FROM: 'Trackr <no-reply@example.com>',
};

describe('parseEnv', () => {
  it('accepts the required variables and leaves optional ones off', () => {
    const e = parseEnv(good);
    expect(e.DATABASE_URL).toBe(good.DATABASE_URL);
    expect(features(e)).toEqual({
      googleSignIn: false,
      resend: false,
      health: false,
      devOutbox: false,
    });
  });

  it('treats empty strings as unset', () => {
    const e = parseEnv({ ...good, RESEND_API_KEY: '', GOOGLE_CLIENT_ID: '' });
    expect(e.RESEND_API_KEY).toBeUndefined();
  });

  it('lists every missing required variable', () => {
    const err = (() => {
      try {
        parseEnv({});
      } catch (e) {
        return e as EnvError;
      }
    })();
    expect(err).toBeInstanceOf(EnvError);
    expect(err!.message).toContain('DATABASE_URL');
    expect(err!.message).toContain('BETTER_AUTH_SECRET');
    expect(err!.message).toContain('BETTER_AUTH_URL');
  });

  it('rejects a short secret and a bad url', () => {
    expect(() => parseEnv({ ...good, BETTER_AUTH_SECRET: 'short' })).toThrow(/at least 32/);
    expect(() => parseEnv({ ...good, BETTER_AUTH_URL: 'not a url' })).toThrow(/BETTER_AUTH_URL/);
  });

  it('requires Google client id and secret together', () => {
    expect(() => parseEnv({ ...good, GOOGLE_CLIENT_ID: 'id' })).toThrow(/together/);
    const e = parseEnv({ ...good, GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 's' });
    expect(features(e).googleSignIn).toBe(true);
  });

  it('validates the token key and requires the Health trio together', () => {
    const key = Buffer.alloc(32, 1).toString('base64');
    expect(() => parseEnv({ ...good, TOKEN_ENC_KEY: 'abc' })).toThrow(/32 bytes/);
    expect(() => parseEnv({ ...good, TOKEN_ENC_KEY: key })).toThrow(/together/);
    const e = parseEnv({
      ...good,
      GOOGLE_HEALTH_CLIENT_ID: 'a',
      GOOGLE_HEALTH_CLIENT_SECRET: 'b',
      TOKEN_ENC_KEY: key,
    });
    expect(features(e).health).toBe(true);
  });

  it('turns the dev outbox on only with ENABLE_DEV_OUTBOX=1 and no Resend key', () => {
    expect(features(parseEnv({ ...good, ENABLE_DEV_OUTBOX: '1' })).devOutbox).toBe(true);
    expect(features(parseEnv({ ...good, ENABLE_DEV_OUTBOX: '0' })).devOutbox).toBe(false);
    expect(features(parseEnv({ ...good, ENABLE_DEV_OUTBOX: '' })).devOutbox).toBe(false);
    expect(
      features(parseEnv({ ...good, ENABLE_DEV_OUTBOX: '1', RESEND_API_KEY: 're_x' })).devOutbox,
    ).toBe(false);
    expect(() => parseEnv({ ...good, ENABLE_DEV_OUTBOX: 'yes' })).toThrow(/ENABLE_DEV_OUTBOX/);
  });

  it('on an https origin, requires Resend and EMAIL_FROM and refuses the dev outbox', () => {
    expect(features(parseEnv(prod)).resend).toBe(true);
    expect(() => parseEnv({ ...prod, RESEND_API_KEY: '' })).toThrow(/RESEND_API_KEY is required/);
    expect(() => parseEnv({ ...prod, EMAIL_FROM: undefined })).toThrow(/EMAIL_FROM is required/);
    expect(() => parseEnv({ ...prod, ENABLE_DEV_OUTBOX: '1' })).toThrow(
      /ENABLE_DEV_OUTBOX must not be on/,
    );
  });
});
