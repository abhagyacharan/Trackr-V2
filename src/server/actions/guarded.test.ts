import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

const getUser = vi.fn();
vi.mock('../auth/session', () => ({ getUser: () => getUser() }));

const { ActionError, GUARD_ERRORS, guarded } = await import('./guarded');
const { createLimiter } = await import('../rate-limit');

const signedIn = {
  id: 'user-a',
  email: 'a@example.com',
  name: 'A',
  emailVerified: true,
  image: null,
};

const rename = guarded(
  z.object({ name: z.string().min(1).max(30) }),
  async ({ userId, input }) => ({
    userId,
    name: input.name,
  }),
);

describe('guarded', () => {
  beforeEach(() => getUser.mockReset());

  it('refuses without a session and never calls the action', async () => {
    getUser.mockResolvedValue(null);
    const fn = vi.fn();
    const action = guarded(z.object({}), fn);
    expect(await action({})).toEqual({ ok: false, error: GUARD_ERRORS.unauthenticated });
    expect(fn).not.toHaveBeenCalled();
  });

  it('refuses input that does not parse', async () => {
    getUser.mockResolvedValue(signedIn);
    expect(await rename({ name: '' })).toEqual({ ok: false, error: GUARD_ERRORS.invalidInput });
    // @ts-expect-error wrong type on purpose
    expect(await rename({ name: 42 })).toEqual({ ok: false, error: GUARD_ERRORS.invalidInput });
  });

  it('passes the session user id and the parsed input', async () => {
    getUser.mockResolvedValue(signedIn);
    expect(await rename({ name: 'Push' })).toEqual({
      ok: true,
      data: { userId: 'user-a', name: 'Push' },
    });
  });

  it('ignores a user id smuggled into the input', async () => {
    getUser.mockResolvedValue(signedIn);
    const action = guarded(z.object({}), async ({ userId }) => userId);
    expect(await action({ userId: 'user-b' } as never)).toEqual({ ok: true, data: 'user-a' });
  });

  it('turns ActionError into its message and other errors into a generic one', async () => {
    getUser.mockResolvedValue(signedIn);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const known = guarded(z.object({}), async () => {
      throw new ActionError('That name is taken.');
    });
    const unknown = guarded(z.object({}), async () => {
      throw new Error('db down at a@example.com');
    });
    expect(await known({})).toEqual({ ok: false, error: 'That name is taken.' });
    expect(await unknown({})).toEqual({ ok: false, error: GUARD_ERRORS.failed });
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('a@example.com');
  });

  it('limits each user: 30 a minute by default, shared by every action', async () => {
    getUser.mockResolvedValue({ ...signedIn, id: 'user-limit' });
    const one = guarded(z.object({}), async () => 1);
    const two = guarded(z.object({}), async () => 2);
    for (let i = 0; i < 15; i++) {
      expect(await one({})).toEqual({ ok: true, data: 1 });
      expect(await two({})).toEqual({ ok: true, data: 2 });
    }
    expect(await one({})).toEqual({ ok: false, error: GUARD_ERRORS.rateLimited });
    // Another user still gets through.
    getUser.mockResolvedValue({ ...signedIn, id: 'user-other' });
    expect(await two({})).toEqual({ ok: true, data: 2 });
  });

  it('takes a stricter limiter and does not call the action past it', async () => {
    getUser.mockResolvedValue({ ...signedIn, id: 'user-strict' });
    const fn = vi.fn(async () => 'done');
    const action = guarded(z.object({}), fn, {
      limiter: createLimiter({ limit: 1, windowMs: 60_000 }),
    });
    expect(await action({})).toEqual({ ok: true, data: 'done' });
    expect(await action({})).toEqual({ ok: false, error: GUARD_ERRORS.rateLimited });
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
