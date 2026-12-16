import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { env } from '../env';

// Google tokens at rest (spec m3-activity §1): AES-256-GCM with TOKEN_ENC_KEY (32 bytes,
// base64), a random 12-byte IV per encryption, stored as iv ‖ tag ‖ ciphertext. The user id is
// the additional authenticated data, so a token copied to another user's row does not decrypt.
// Never log the plain text or pass it outside src/server/google/.

const IV_BYTES = 12;
const TAG_BYTES = 16;

export class TokenKeyMissingError extends Error {
  constructor() {
    super('TOKEN_ENC_KEY is not set: Google tokens cannot be encrypted or decrypted');
    this.name = 'TokenKeyMissingError';
  }
}

export class TokenDecryptError extends Error {
  constructor() {
    super('Stored Google token could not be decrypted (wrong key, user or a damaged value)');
    this.name = 'TokenDecryptError';
  }
}

function key(): Buffer {
  const k = env.TOKEN_ENC_KEY;
  if (!k) throw new TokenKeyMissingError();
  const buf = Buffer.from(k, 'base64');
  // env.ts already checks this; kept so a bad key can never silently weaken the cipher.
  if (buf.length !== 32) throw new TokenKeyMissingError();
  return buf;
}

/** `plain` encrypted for `userId`: iv (12) ‖ tag (16) ‖ ciphertext. */
export function encryptToken(plain: string, userId: string): Buffer {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key(), iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(Buffer.from(userId, 'utf8'));
  const ciphertext = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]);
}

/** The token `encryptToken` stored for `userId`; throws TokenDecryptError on any mismatch. */
export function decryptToken(buf: Buffer, userId: string): string {
  const k = key();
  if (buf.length < IV_BYTES + TAG_BYTES) throw new TokenDecryptError();
  const iv = buf.subarray(0, IV_BYTES);
  const tag = buf.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
  const ciphertext = buf.subarray(IV_BYTES + TAG_BYTES);
  try {
    const decipher = createDecipheriv('aes-256-gcm', k, iv, { authTagLength: TAG_BYTES });
    decipher.setAAD(Buffer.from(userId, 'utf8'));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch {
    throw new TokenDecryptError();
  }
}
