import { hash, verify } from '@node-rs/argon2';

// argon2id (the library default) with OWASP's minimum: 19 MiB, 2 passes, 1 lane.
// Decision 2026-12-13: argon2id instead of Better Auth's default scrypt.
const options = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export function hashPassword(password: string): Promise<string> {
  return hash(password, options);
}

export async function verifyPassword({
  hash: stored,
  password,
}: {
  hash: string;
  password: string;
}): Promise<boolean> {
  // A hash that is not argon2 (or is corrupt) is a failed sign-in, not a crash.
  try {
    return await verify(stored, password);
  } catch {
    return false;
  }
}
