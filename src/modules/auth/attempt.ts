import { toAuthError, type AuthErrorCode } from '@/lib/auth-errors';

export type AuthFailure = {
  code: AuthErrorCode;
  message: string;
  detail?: string;
  /** Seconds the server asked us to wait (X-Retry-After on a 429), if it said. */
  retryAfter?: number;
};

type CallOptions = { onError: (ctx: { response: Response }) => void };

/**
 * Runs one Better Auth client call and turns every failure (the `{ error }` result or a
 * rejected fetch) into our copy. Returns null on success. The call gets `fetchOptions` so a
 * 429's `X-Retry-After` header is not lost.
 */
export async function attempt(
  call: (fetchOptions: CallOptions) => Promise<{ error?: unknown }>,
): Promise<AuthFailure | null> {
  let retryAfter: number | undefined;
  const fetchOptions: CallOptions = {
    onError: ({ response }) => {
      const n = Number(response.headers.get('X-Retry-After'));
      if (Number.isFinite(n) && n > 0) retryAfter = n;
    },
  };
  try {
    const result = await call(fetchOptions);
    if (!result.error) return null;
    return { ...toAuthError(result.error), retryAfter };
  } catch (err) {
    return { ...toAuthError(err), retryAfter };
  }
}
