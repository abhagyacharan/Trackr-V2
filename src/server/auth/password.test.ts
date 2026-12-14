import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password';

describe('password hashing', () => {
  it('hashes with argon2id and verifies', async () => {
    const h = await hashPassword('liftheavy2026');
    expect(h.startsWith('$argon2id$')).toBe(true);
    expect(h).toContain('m=19456,t=2,p=1');
    expect(await verifyPassword({ hash: h, password: 'liftheavy2026' })).toBe(true);
    expect(await verifyPassword({ hash: h, password: 'liftheavy2025' })).toBe(false);
  });

  it('treats a non-argon2 hash as a wrong password', async () => {
    expect(await verifyPassword({ hash: 'salt:scrypt-hash', password: 'x' })).toBe(false);
  });
});
