import { beforeEach, describe, expect, it, vi } from 'vitest';

const fakeEnv: { TOKEN_ENC_KEY?: string } = {};
vi.mock('../env', () => ({ env: fakeEnv }));

const { TokenDecryptError, TokenKeyMissingError, decryptToken, encryptToken } =
  await import('./token-cipher');

const KEY = Buffer.alloc(32, 7).toString('base64');
const OTHER_KEY = Buffer.alloc(32, 8).toString('base64');
const TOKEN = '1//0g-refresh-token-ÄÖ-🙂';

beforeEach(() => {
  fakeEnv.TOKEN_ENC_KEY = KEY;
});

describe('token cipher', () => {
  it('round-trips for the same user', () => {
    const buf = encryptToken(TOKEN, 'user-a');
    expect(decryptToken(buf, 'user-a')).toBe(TOKEN);
    expect(decryptToken(encryptToken('', 'user-a'), 'user-a')).toBe('');
  });

  it('lays out iv (12) ‖ tag (16) ‖ ciphertext with a fresh iv each time', () => {
    const a = encryptToken(TOKEN, 'user-a');
    const b = encryptToken(TOKEN, 'user-a');
    expect(a.length).toBe(12 + 16 + Buffer.byteLength(TOKEN, 'utf8'));
    expect(a.subarray(0, 12).equals(b.subarray(0, 12))).toBe(false);
    expect(a.equals(b)).toBe(false);
    expect(a.includes(Buffer.from('refresh-token'))).toBe(false);
  });

  it('refuses another user id', () => {
    const buf = encryptToken(TOKEN, 'user-a');
    expect(() => decryptToken(buf, 'user-b')).toThrow(TokenDecryptError);
  });

  it('refuses a flipped byte anywhere', () => {
    const buf = encryptToken(TOKEN, 'user-a');
    for (const i of [0, 11, 12, 27, 28, buf.length - 1]) {
      const bad = Buffer.from(buf);
      bad[i] ^= 0x01;
      expect(() => decryptToken(bad, 'user-a'), `byte ${i}`).toThrow(TokenDecryptError);
    }
  });

  it('refuses a short value and another key', () => {
    expect(() => decryptToken(Buffer.alloc(20), 'user-a')).toThrow(TokenDecryptError);
    const buf = encryptToken(TOKEN, 'user-a');
    fakeEnv.TOKEN_ENC_KEY = OTHER_KEY;
    expect(() => decryptToken(buf, 'user-a')).toThrow(TokenDecryptError);
  });

  it('throws a clear error when the key is unset', () => {
    const buf = encryptToken(TOKEN, 'user-a');
    fakeEnv.TOKEN_ENC_KEY = undefined;
    expect(() => encryptToken(TOKEN, 'user-a')).toThrow(TokenKeyMissingError);
    expect(() => encryptToken(TOKEN, 'user-a')).toThrow(/TOKEN_ENC_KEY is not set/);
    expect(() => decryptToken(buf, 'user-a')).toThrow(TokenKeyMissingError);
  });

  it('never puts the token in an error message', () => {
    const buf = encryptToken(TOKEN, 'user-a');
    try {
      decryptToken(buf, 'user-b');
    } catch (e) {
      expect(String((e as Error).message)).not.toContain(TOKEN);
    }
  });
});
