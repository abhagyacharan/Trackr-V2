import { env, features } from '@/server/env';
import { GoogleError, getIdentity } from '@/server/google/health-client';
import {
  clearPendingCookie,
  exchangeCode,
  hasScope,
  readPendingCookie,
  revokeToken,
  sameState,
  type Tokens,
} from '@/server/google/oauth';
import { saveConnection, storedHealthUserId } from '@/server/google/sync';
import { sessionUserId } from '@/server/http';

export const dynamic = 'force-dynamic';

type Outcome = 'connected' | 'denied' | 'no_fitbit' | 'state' | 'scope' | 'failed' | 'signin';

const TARGET: Record<Outcome, string> = {
  connected: '/activity?connected=1',
  denied: '/activity?error=denied',
  no_fitbit: '/activity?error=no_fitbit',
  state: '/activity?error=state',
  scope: '/activity?error=scope',
  failed: '/activity?error=failed',
  signin: `/signin?next=${encodeURIComponent('/activity')}`,
};

/** 302 to the outcome's page; the pending cookie is cleared on every outcome. */
const to = (outcome: Outcome) => {
  const headers = new Headers({
    location: new URL(TARGET[outcome], env.BETTER_AUTH_URL).toString(),
    'cache-control': 'no-store',
  });
  headers.append('set-cookie', clearPendingCookie());
  return new Response(null, { status: 302, headers });
};

/**
 * GET /api/google/callback?code&state (Google's redirect, spec m3-activity §2): state must match
 * the cookie set by /api/google/connect for this signed-in user; exchange the code with the
 * PKCE verifier; the activity scope must be granted (sleep and health metrics are optional and
 * stored as granted or not, spec m6-sleep-heart §1); the identity call gives healthUserId
 * (ACCOUNT_NOT_LINKED → store nothing). Then store the connection and 302 to
 * /activity?connected=1, or /activity?error=denied|no_fitbit|state|scope|failed.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const userId = await sessionUserId(request);
  if (!userId) return to('signin');

  const pending = readPendingCookie(request);
  const state = params.get('state');
  if (!pending || !state || !sameState(state, pending.state) || pending.userId !== userId) {
    return to('state');
  }
  const error = params.get('error');
  if (error === 'access_denied') return to('denied');
  const code = params.get('code');
  if (error || !code || !features(env).health) return to('failed');

  let tokens: Tokens;
  try {
    tokens = await exchangeCode(code, pending.verifier);
  } catch (err) {
    console.warn(
      '[google] code exchange failed:',
      err instanceof GoogleError ? err.code : 'unknown error',
    );
    return to('failed');
  }

  // From here on nothing is stored unless every check passes. Revoking a token ends the whole
  // grant, and a failed Reconnect of the account already stored would kill its working token;
  // so the new grant is revoked only when the user has no connection, or when the identity call
  // proved this is another account than the stored one.
  const stored = await storedHealthUserId(userId);
  let healthUserId: string | null = null;
  const giveUp = async (outcome: Outcome) => {
    if (stored == null || (healthUserId != null && healthUserId !== stored)) {
      await revokeToken(tokens.refreshToken ?? tokens.accessToken);
    }
    return to(outcome);
  };

  if (!hasScope(tokens.scope)) return giveUp('scope');
  const refreshToken = tokens.refreshToken;
  if (!refreshToken) return giveUp('failed');

  let identity: string;
  try {
    identity = healthUserId = (await getIdentity(tokens.accessToken)).healthUserId;
  } catch (err) {
    if (err instanceof GoogleError && err.code === 'no_fitbit') return giveUp('no_fitbit');
    console.warn(
      '[google] identity failed:',
      err instanceof GoogleError ? err.code : 'unknown error',
    );
    return giveUp('failed');
  }

  try {
    await saveConnection(userId, { ...tokens, refreshToken }, identity);
  } catch (err) {
    console.error(
      '[google] storing the connection failed:',
      err instanceof Error ? err.name : 'unknown error',
    );
    return giveUp('failed');
  }
  return to('connected');
}
