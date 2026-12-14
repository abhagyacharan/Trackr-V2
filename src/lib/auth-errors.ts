// One table from Better Auth's errors to the auth screens' copy (prototypes 0b, 0d, 0e, 0f, 0g
// and _auth.js). Messages never say whether an email has an account, except EMAIL_TAKEN,
// which only sign-up returns.

export type AuthErrorCode =
  | 'EMAIL_TAKEN'
  | 'INVALID_CREDENTIALS'
  | 'INVALID_EMAIL'
  | 'RATE_LIMITED'
  | 'WEAK_PASSWORD'
  | 'BREACHED_PASSWORD'
  | 'TOKEN_EXPIRED'
  | 'ACCOUNT_NOT_LINKED'
  | 'GOOGLE_CANCELLED'
  | 'NETWORK'
  | 'UNKNOWN';

/** `message` is the headline (or the whole field error); `detail` the second line, if any. */
export type AuthErrorCopy = { message: string; detail?: string };

export const authErrorCopy: Record<AuthErrorCode, AuthErrorCopy> = {
  // 0b "Email taken"
  EMAIL_TAKEN: {
    message: 'An account with this email exists',
    detail: 'Sign in instead, or reset your password if you forgot it.',
  },
  // 0d "Wrong"
  INVALID_CREDENTIALS: {
    message: 'Email or password is wrong',
    detail: 'Check both, or reset your password.',
  },
  // 0e "Invalid email" (field error)
  INVALID_EMAIL: { message: 'Enter a full email address, like you@example.com.' },
  // 0d "Slowed down"; use rateLimitedDetail(seconds) when the wait is known.
  RATE_LIMITED: {
    message: 'Too many tries',
    detail: 'Wait a minute, then try again. Or reset your password.',
  },
  // 0b "Short password" (field error); the screen may add "7 so far."
  WEAK_PASSWORD: { message: 'Use at least 10 characters.' },
  // 0b "Breached password", 0f "Field error" (field error)
  BREACHED_PASSWORD: {
    message: 'This password has shown up in a data breach. Choose another one.',
  },
  // 0f "Expired or used" (0g has its own 24-hour wording for verification links)
  TOKEN_EXPIRED: {
    message: 'This link has expired',
    detail: 'Reset links work once, for 1 hour. Ask for a new one and use the newest email.',
  },
  // 0a: Google found a Trackr account with this address that has a password and no verified email
  ACCOUNT_NOT_LINKED: {
    message: 'This email already has a Trackr password',
    detail: 'Sign in with your email and password. Never set one? Use Forgot password on Sign in.',
  },
  // 0a "Google cancelled"
  GOOGLE_CANCELLED: {
    message: 'Google sign-in was cancelled',
    detail: 'Try again, or sign up with your email.',
  },
  // _auth.js offlineNote
  NETWORK: {
    message: 'Needs a connection',
    detail: 'Signing in needs the internet. Check your signal and try again.',
  },
  // Not in the prototypes: the generic fallback.
  UNKNOWN: { message: 'Something went wrong', detail: 'Try again in a moment.' },
};

export function rateLimitedDetail(seconds: number): string {
  return `Wait ${Math.max(1, Math.ceil(seconds))} seconds, then try again. Or reset your password.`;
}

// Better Auth error codes (BASE_ERROR_CODES and the haveIBeenPwned plugin) to ours.
const byBetterAuthCode: Record<string, AuthErrorCode> = {
  USER_ALREADY_EXISTS: 'EMAIL_TAKEN',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'EMAIL_TAKEN',
  INVALID_EMAIL_OR_PASSWORD: 'INVALID_CREDENTIALS',
  INVALID_PASSWORD: 'INVALID_CREDENTIALS',
  CREDENTIAL_ACCOUNT_NOT_FOUND: 'INVALID_CREDENTIALS',
  USER_NOT_FOUND: 'INVALID_CREDENTIALS',
  INVALID_EMAIL: 'INVALID_EMAIL',
  PASSWORD_TOO_SHORT: 'WEAK_PASSWORD',
  PASSWORD_TOO_LONG: 'WEAK_PASSWORD',
  PASSWORD_COMPROMISED: 'BREACHED_PASSWORD',
  INVALID_TOKEN: 'TOKEN_EXPIRED',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  // OAuth callback errors (`/?error=` on 0a)
  ACCOUNT_NOT_LINKED: 'ACCOUNT_NOT_LINKED',
  ACCESS_DENIED: 'GOOGLE_CANCELLED',
  USER_CANCELLED_AUTHORIZE: 'GOOGLE_CANCELLED',
};

type ErrorLike = {
  code?: unknown;
  status?: unknown;
  statusCode?: unknown;
  body?: { code?: unknown } | null;
};

/**
 * Maps whatever a Better Auth call failed with to our code and copy. Accepts the client's
 * `{ error }` object (`{ code?, status, message }`), a server `APIError` (`body.code`,
 * `statusCode`), a fetch TypeError (offline), or a bare Better Auth code string such as the
 * `?error=` of a redirect.
 */
export function toAuthError(err: unknown): {
  code: AuthErrorCode;
  message: string;
  detail?: string;
} {
  const code = classify(err);
  return { code, ...authErrorCopy[code] };
}

function classify(err: unknown): AuthErrorCode {
  if (err == null) return 'UNKNOWN';
  if (typeof err === 'string') return byBetterAuthCode[err.toUpperCase()] ?? 'UNKNOWN';
  if (err instanceof TypeError) return 'NETWORK';
  if (typeof err !== 'object') return 'UNKNOWN';

  const e = err as ErrorLike;
  const status =
    typeof e.status === 'number' ? e.status : typeof e.statusCode === 'number' ? e.statusCode : 0;
  if (status === 429) return 'RATE_LIMITED';

  const raw =
    typeof e.code === 'string' ? e.code : typeof e.body?.code === 'string' ? e.body.code : '';
  const mapped = byBetterAuthCode[raw.toUpperCase()];
  if (mapped) return mapped;

  // Better Fetch reports a request that never reached the server with status 0.
  if (e.status === 0) return 'NETWORK';
  return 'UNKNOWN';
}
