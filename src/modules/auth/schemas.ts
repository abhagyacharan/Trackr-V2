import { z } from 'zod';

// Client-side checks that mirror the server (Better Auth: email format, password 10 to 128
// characters). The server stays the authority; these only give words under the field early.

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;

export const EMAIL_MESSAGE = 'Enter a full email address, like you@example.com.';

export const emailSchema = z
  .string()
  .trim()
  .pipe(z.email({ error: EMAIL_MESSAGE }));

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, { error: `Use at least ${PASSWORD_MIN} characters.` })
  .max(PASSWORD_MAX, { error: `Use at most ${PASSWORD_MAX} characters.` });

export const signUpSchema = z.object({ email: emailSchema, password: passwordSchema });
export const forgotSchema = z.object({ email: emailSchema });
export const resetSchema = z.object({ password: passwordSchema });

/** Sign-in sends whatever was typed: a wrong password is the server's to judge, not ours. */
export const signInSchema = z.object({
  email: z.string().trim().min(1),
  password: z.string().min(1),
});

/** The message for a bad email, or null when it is fine (empty counts as bad). */
export function emailError(value: string): string | null {
  return emailSchema.safeParse(value).success ? null : EMAIL_MESSAGE;
}

/** "Use at least 10 characters. 7 so far." while typing; null when long enough. */
export function passwordError(value: string): string | null {
  const length = [...value].length;
  if (length > PASSWORD_MAX) return `Use at most ${PASSWORD_MAX} characters.`;
  if (length >= PASSWORD_MIN) return null;
  const base = `Use at least ${PASSWORD_MIN} characters.`;
  return length > 0 ? `${base} ${length} so far.` : base;
}

/** "12 characters. Good." once the rule is met; null before that. */
export function passwordGood(value: string): string | null {
  if (passwordError(value) !== null) return null;
  return `${[...value].length} characters. Good.`;
}
