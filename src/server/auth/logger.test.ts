import { afterEach, describe, expect, it, vi } from 'vitest';
import { logAuth, redactEmails } from './logger';

describe('redactEmails', () => {
  it('removes every email address', () => {
    expect(redactEmails('Sign-up attempt for existing email: sam.lifts+1@example.co.uk')).toBe(
      'Sign-up attempt for existing email: [email]',
    );
    expect(redactEmails('a@b.io and c.d@e.org')).toBe('[email] and [email]');
    expect(redactEmails('no address here')).toBe('no address here');
  });
});

describe('logAuth', () => {
  afterEach(() => vi.restoreAllMocks());

  it('redacts the message and the extra arguments', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    logAuth('error', 'failed for x@y.com', new Error('user z@w.com'), { email: 'q@r.com' });
    const printed = JSON.stringify(spy.mock.calls);
    expect(printed).not.toMatch(/@\w+\.(com)/);
    expect(printed).toContain('[email]');
  });
});
