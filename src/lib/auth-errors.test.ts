import { describe, expect, it } from 'vitest';
import { authErrorCopy, rateLimitedDetail, toAuthError } from './auth-errors';

describe('toAuthError', () => {
  it.each([
    [{ code: 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL', status: 422 }, 'EMAIL_TAKEN'],
    [{ code: 'USER_ALREADY_EXISTS', status: 422 }, 'EMAIL_TAKEN'],
    [{ code: 'INVALID_EMAIL_OR_PASSWORD', status: 401 }, 'INVALID_CREDENTIALS'],
    [{ code: 'INVALID_EMAIL', status: 400 }, 'INVALID_EMAIL'],
    [{ code: 'PASSWORD_TOO_SHORT', status: 400 }, 'WEAK_PASSWORD'],
    [{ code: 'PASSWORD_TOO_LONG', status: 400 }, 'WEAK_PASSWORD'],
    [{ code: 'PASSWORD_COMPROMISED', status: 400 }, 'BREACHED_PASSWORD'],
    [{ code: 'ACCOUNT_NOT_LINKED', status: 400 }, 'ACCOUNT_NOT_LINKED'],
    [{ code: 'INVALID_TOKEN', status: 400 }, 'TOKEN_EXPIRED'],
    [{ code: 'TOKEN_EXPIRED', status: 401 }, 'TOKEN_EXPIRED'],
    [{ status: 429, message: 'Too many requests. Please try again later.' }, 'RATE_LIMITED'],
    [{ status: 500, message: 'boom' }, 'UNKNOWN'],
    [{ code: 'SOMETHING_NEW', status: 400 }, 'UNKNOWN'],
  ] as const)('maps the client error %j to %s', (err, code) => {
    expect(toAuthError(err).code).toBe(code);
  });

  it('reads a server APIError shape (body.code, statusCode)', () => {
    expect(toAuthError({ statusCode: 422, body: { code: 'USER_ALREADY_EXISTS' } }).code).toBe(
      'EMAIL_TAKEN',
    );
    expect(toAuthError({ statusCode: 429, body: {} }).code).toBe('RATE_LIMITED');
  });

  it('treats a failed fetch as NETWORK', () => {
    expect(toAuthError(new TypeError('Failed to fetch')).code).toBe('NETWORK');
    expect(toAuthError({ status: 0 }).code).toBe('NETWORK');
  });

  it('maps a redirect ?error= code string', () => {
    expect(toAuthError('INVALID_TOKEN').code).toBe('TOKEN_EXPIRED');
    expect(toAuthError('access_denied').code).toBe('GOOGLE_CANCELLED');
    expect(toAuthError('account_not_linked').code).toBe('ACCOUNT_NOT_LINKED');
    expect(toAuthError('server_error').code).toBe('UNKNOWN');
  });

  it('falls back to UNKNOWN for nothing useful', () => {
    expect(toAuthError(null).code).toBe('UNKNOWN');
    expect(toAuthError(42).code).toBe('UNKNOWN');
    expect(toAuthError(new Error('x')).code).toBe('UNKNOWN');
  });

  it('returns the copy from the table', () => {
    expect(toAuthError({ code: 'INVALID_EMAIL_OR_PASSWORD' })).toEqual({
      code: 'INVALID_CREDENTIALS',
      ...authErrorCopy.INVALID_CREDENTIALS,
    });
  });

  it('never says whether an email exists except EMAIL_TAKEN', () => {
    for (const [code, copy] of Object.entries(authErrorCopy)) {
      if (code === 'EMAIL_TAKEN') continue;
      const words = `${copy.message} ${copy.detail ?? ''}`.toLowerCase();
      expect(words).not.toMatch(/account (with this email )?exists|no account|not found/);
    }
  });
});

describe('rateLimitedDetail', () => {
  it('puts the wait in whole seconds', () => {
    expect(rateLimitedDetail(29.2)).toBe(
      'Wait 30 seconds, then try again. Or reset your password.',
    );
  });
});
