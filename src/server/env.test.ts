import { describe, expect, it } from 'vitest';
import {
  EnvError,
  GOOGLE_URL_DEFAULTS,
  contactEmail,
  features,
  googleUrls,
  parseEnv,
  startupWarnings,
} from './env';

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
      contact: false,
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

  it('uses Google’s real URLs unless overridden, and refuses overrides on https', () => {
    expect(googleUrls(parseEnv(good))).toEqual(GOOGLE_URL_DEFAULTS);
    expect(GOOGLE_URL_DEFAULTS).toEqual({
      oauth: 'https://accounts.google.com',
      token: 'https://oauth2.googleapis.com',
      healthApi: 'https://health.googleapis.com',
    });
    const fake = parseEnv({
      ...good,
      GOOGLE_OAUTH_URL: 'http://127.0.0.1:4010/',
      GOOGLE_TOKEN_URL: 'http://127.0.0.1:4010',
      GOOGLE_HEALTH_API_URL: '',
    });
    expect(googleUrls(fake)).toEqual({
      oauth: 'http://127.0.0.1:4010',
      token: 'http://127.0.0.1:4010',
      healthApi: 'https://health.googleapis.com',
    });
    expect(() => parseEnv({ ...good, GOOGLE_TOKEN_URL: 'not a url' })).toThrow(/GOOGLE_TOKEN_URL/);
    expect(() => parseEnv(prod)).not.toThrow();
    for (const name of ['GOOGLE_OAUTH_URL', 'GOOGLE_TOKEN_URL', 'GOOGLE_HEALTH_API_URL']) {
      expect(() => parseEnv({ ...prod, [name]: 'http://127.0.0.1:4010' }), name).toThrow(
        new RegExp(`${name} must not be set when BETTER_AUTH_URL is https`),
      );
    }
  });

  it('takes DISABLE_JOBS as 0 or 1 only', () => {
    expect(parseEnv(good).DISABLE_JOBS).toBeUndefined();
    expect(parseEnv({ ...good, DISABLE_JOBS: '1' }).DISABLE_JOBS).toBe('1');
    expect(parseEnv({ ...good, DISABLE_JOBS: '0' }).DISABLE_JOBS).toBe('0');
    expect(parseEnv({ ...good, DISABLE_JOBS: '' }).DISABLE_JOBS).toBeUndefined();
    expect(() => parseEnv({ ...good, DISABLE_JOBS: 'true' })).toThrow(/DISABLE_JOBS/);
  });
});

describe('contactEmail', () => {
  it('is CONTACT_EMAIL, else FITBIT_ACCESS_CONTACT, else null', () => {
    expect(contactEmail(parseEnv(good))).toBeNull();
    expect(features(parseEnv(good)).contact).toBe(false);
    const fitbit = parseEnv({ ...good, FITBIT_ACCESS_CONTACT: 'fitbit@example.com' });
    expect(contactEmail(fitbit)).toBe('fitbit@example.com');
    const both = parseEnv({
      ...good,
      FITBIT_ACCESS_CONTACT: 'fitbit@example.com',
      CONTACT_EMAIL: 'hello@example.com',
    });
    expect(contactEmail(both)).toBe('hello@example.com');
    expect(features(both).contact).toBe(true);
  });

  it('refuses a CONTACT_EMAIL that is not an email, and treats empty as unset', () => {
    expect(() => parseEnv({ ...good, CONTACT_EMAIL: 'not an email' })).toThrow(EnvError);
    expect(parseEnv({ ...good, CONTACT_EMAIL: '' }).CONTACT_EMAIL).toBeUndefined();
  });
});

describe('contactEmail fallback and the start-up warning', () => {
  it('uses FITBIT_ACCESS_CONTACT only when it is an email', () => {
    expect(contactEmail(parseEnv({ ...good, FITBIT_ACCESS_CONTACT: 'Ask Bhagya' }))).toBeNull();
    expect(
      contactEmail(parseEnv({ ...good, FITBIT_ACCESS_CONTACT: 'https://example.com/contact' })),
    ).toBeNull();
    expect(contactEmail(parseEnv({ ...good, FITBIT_ACCESS_CONTACT: ' me@example.com ' }))).toBe(
      'me@example.com',
    );
    expect(features(parseEnv({ ...good, FITBIT_ACCESS_CONTACT: 'not an address' })).contact).toBe(
      false,
    );
  });

  it('warns on https without a contact address, and only then', () => {
    expect(startupWarnings(parseEnv(prod))).toEqual([expect.stringMatching(/CONTACT_EMAIL/)]);
    expect(startupWarnings(parseEnv({ ...prod, FITBIT_ACCESS_CONTACT: 'a name' }))).toHaveLength(1);
    expect(startupWarnings(parseEnv({ ...prod, CONTACT_EMAIL: 'hello@example.com' }))).toEqual([]);
    expect(
      startupWarnings(parseEnv({ ...prod, FITBIT_ACCESS_CONTACT: 'hello@example.com' })),
    ).toEqual([]);
    expect(startupWarnings(parseEnv(good))).toEqual([]);
  });

  it('never fails start-up for a missing contact address', () => {
    expect(() => parseEnv(prod)).not.toThrow();
  });
});
