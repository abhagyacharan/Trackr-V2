import { TZDate } from '@date-fns/tz';
import { and, eq, isNotNull, isNull, lte, or, sql } from 'drizzle-orm';
import {
  mergeRollups,
  parseRollups,
  RollupParseError,
  type RollupPart,
} from '@/modules/activity/rollup';
import { ROLLUP_TYPES } from '@/modules/activity/schema';
import type { ActivitySyncResult } from '@/modules/activity/types';
import { addDays, todayIn } from '@/modules/today/dates';
import { db } from '../db';
import { googleConnection, profile } from '../db/schema';
import { deleteActivity, upsertActivityDays } from '../data/activity';
import { getProfile } from '../data/profile';
import { dailyRollUp, GoogleError, isTransient } from './health-client';
import { refreshAccessToken, revokeToken, type Tokens } from './oauth';
import {
  decryptToken,
  encryptToken,
  TokenDecryptError,
  TokenKeyMissingError,
} from './token-cipher';

// The Fitbit sync (spec m3-activity §2; architecture.md Jobs `fitbit.*`). Every function takes
// the signed-in (or claimed) `userId` and touches only that user's rows. Tokens are decrypted
// here and never leave this folder; errors are stored as short codes, never response bodies.

/** Refresh the access token when it expires within this long. */
const REFRESH_EARLY_MS = 60_000;
/** The most a sync fetches: the last 30 days (a first sync, or a last sync that long ago). */
export const FULL_SYNC_DAYS = 30;
/** After consent, the browser's ?connected=1 POST does the first sync; the tick waits this long. */
export const FIRST_SYNC_GRACE_MS = 5 * 60_000;
/** Calories and active minutes allow 14 days per dailyRollUp call. */
export const WINDOW_DAYS = 14;
/** 429 / 5xx: retry no sooner than this, plus up to BACKOFF_JITTER_MS. */
export const BACKOFF_MS = 15 * 60_000;
const BACKOFF_JITTER_MS = 5 * 60_000;
/** The nightly sync runs at this local hour. */
const NIGHTLY_HOUR = 3;
/** A claim (tick or POST /api/activity/sync) holds the row this long. */
export const CLAIM_MINUTES = 5;
/** SQL for now() + the claim (the database's clock, so app servers never disagree). */
export const CLAIM_UNTIL = sql`now() + interval '5 minutes'`;

type Connection = typeof googleConnection.$inferSelect;

const NONE: ActivitySyncResult = { status: 'none', lastSyncedAt: null, error: null };

/** The user's connection as an ActivitySyncResult (status 'none' when there is none). */
export async function readSyncResult(userId: string): Promise<ActivitySyncResult> {
  const [row] = await db
    .select({
      status: googleConnection.status,
      lastSyncedAt: googleConnection.lastSyncedAt,
      lastError: googleConnection.lastError,
    })
    .from(googleConnection)
    .where(eq(googleConnection.userId, userId))
    .limit(1);
  if (!row) return NONE;
  return {
    status: row.status,
    lastSyncedAt: row.lastSyncedAt?.toISOString() ?? null,
    error: row.lastError,
  };
}

/** The next 03:00 strictly after `now` in `timeZone`. */
export function nextNightly(timeZone: string, now: Date): Date {
  for (let i = 0; i <= 1; i++) {
    const [y, m, d] = addDays(todayIn(timeZone, now), i).split('-').map(Number);
    const at = new TZDate(y, m - 1, d, NIGHTLY_HOUR, 0, 0, timeZone);
    if (at.getTime() > now.getTime()) return new Date(at.getTime());
  }
  // Unreachable: tomorrow's 03:00 is always after now.
  return new Date(now.getTime() + 86_400_000);
}

/**
 * When an active connection syncs next: the next 03:00 in `timeZone`, or when access ends if
 * that is sooner (so Today and Activity show "reconnect" on time).
 */
export function nextScheduledSync(
  timeZone: string,
  refreshExpiresAt: Date | null,
  now: Date,
): Date {
  const next = nextNightly(timeZone, now);
  const endsSooner = refreshExpiresAt && refreshExpiresAt > now && refreshExpiresAt < next;
  return endsSooner ? refreshExpiresAt : next;
}

/**
 * After the profile's time zone changed (updatePreferences): moves an active connection's
 * next_sync_at to the next 03:00 in the new zone (capped by refresh_expires_at). A pending
 * first sync or retry after an error (last_synced_at null or last_error set) keeps its sooner
 * time. Returns whether a row moved.
 *
 * One UPDATE, so its conditions and the cap are read from the row it writes (no read, then
 * write). A claimed row is not skipped: a sync in flight takes the row lock to finish and reads
 * the zone under it (syncUser), so whichever of the two writes last uses the new zone.
 */
export async function rescheduleForTimeZone(
  userId: string,
  timeZone: string,
  now: Date = new Date(),
): Promise<boolean> {
  const nightly = nextNightly(timeZone, now).toISOString();
  const nowIso = now.toISOString();
  const moved = await db
    .update(googleConnection)
    .set({
      nextSyncAt: sql`case
        when ${googleConnection.refreshExpiresAt} > ${nowIso}::timestamptz
          and ${googleConnection.refreshExpiresAt} < ${nightly}::timestamptz
        then ${googleConnection.refreshExpiresAt}
        else ${nightly}::timestamptz
      end`,
    })
    .where(
      and(
        eq(googleConnection.userId, userId),
        eq(googleConnection.status, 'active'),
        isNotNull(googleConnection.lastSyncedAt),
        isNull(googleConnection.lastError),
      ),
    )
    .returning({ userId: googleConnection.userId });
  return moved.length > 0;
}

/**
 * The civil-date windows [start, endExclusive) to fetch for `today`, in windows of at most 14
 * days. `lastSyncedDate` is the last sync's date in the profile's time zone (null: never). The
 * range starts the day before the last sync (Fitbit may have added data to it since), or
 * yesterday if that is earlier, so no day between two syncs is skipped (expiry and reconnect,
 * a long backoff, a phone that syncs late); never more than the last 30 days.
 */
export function syncWindows(today: string, lastSyncedDate: string | null): [string, string][] {
  const end = addDays(today, 1);
  const oldest = addDays(today, -(FULL_SYNC_DAYS - 1));
  let first = oldest;
  if (lastSyncedDate != null) {
    const sinceLast = addDays(lastSyncedDate, -1);
    const yesterday = addDays(today, -1);
    first = sinceLast < yesterday ? sinceLast : yesterday;
    if (first < oldest) first = oldest;
  }
  const out: [string, string][] = [];
  for (let start = first; start < end;) {
    const next = addDays(start, WINDOW_DAYS);
    out.push([start, next < end ? next : end]);
    start = next;
  }
  return out;
}

async function fetchParts(accessToken: string, windows: [string, string][]) {
  const parts: RollupPart[] = [];
  for (const [start, end] of windows) {
    const results = await Promise.all(
      ROLLUP_TYPES.map(async (type) => ({
        type,
        days: parseRollups(type, await dailyRollUp(accessToken, type, start, end)),
      })),
    );
    parts.push(...results);
  }
  return parts;
}

/** Only this grant's row: a disconnect or reconnect while we worked makes the write a no-op. */
const sameGrant = (userId: string, refreshTokenEnc: Buffer) =>
  and(eq(googleConnection.userId, userId), eq(googleConnection.refreshTokenEnc, refreshTokenEnc));

const errorCode = (err: unknown): string => {
  if (err instanceof GoogleError) return err.code;
  if (err instanceof RollupParseError) return 'parse';
  return 'failed';
};

/**
 * Syncs the user's Fitbit days (spec §2): refreshes the access token when it expires within
 * 60 s, fetches the four types (the last 30 days on a first sync, else from the day before the
 * last sync, or yesterday if earlier, to today; see syncWindows), upserts activity_day and schedules the next 03:00. A dead refresh
 * token (or refresh_expires_at passed, checked without calling Google) → 'expired'; 429 / 5xx →
 * keep data, set last_error, retry after 15 min. Never throws for a Google failure.
 */
export async function syncUser(
  userId: string,
  opts: { now?: Date } = {},
): Promise<ActivitySyncResult> {
  const now = opts.now ?? new Date();
  const [row] = await db
    .select()
    .from(googleConnection)
    .where(eq(googleConnection.userId, userId))
    .limit(1);
  if (!row) return NONE;
  if (row.status === 'expired') return readSyncResult(userId);

  let grant = row.refreshTokenEnc;
  const update = (set: Partial<Connection>) =>
    db.update(googleConnection).set(set).where(sameGrant(userId, grant));

  if (row.refreshExpiresAt && row.refreshExpiresAt.getTime() <= now.getTime()) {
    await update({ status: 'expired', lastError: null });
    return readSyncResult(userId);
  }

  try {
    let accessToken = decryptToken(row.accessTokenEnc, userId);
    let refreshed = false;
    let refreshExpiresAt = row.refreshExpiresAt;

    const refresh = async () => {
      const t: Tokens = await refreshAccessToken(decryptToken(grant, userId), now);
      const set: Partial<Connection> = {
        accessTokenEnc: encryptToken(t.accessToken, userId),
        accessExpiresAt: t.accessExpiresAt,
      };
      // Google may rotate the refresh token or restate when it ends; otherwise keep ours.
      if (t.refreshToken) set.refreshTokenEnc = encryptToken(t.refreshToken, userId);
      if (t.refreshExpiresAt) set.refreshExpiresAt = refreshExpiresAt = t.refreshExpiresAt;
      await update(set);
      if (set.refreshTokenEnc) grant = set.refreshTokenEnc;
      accessToken = t.accessToken;
      refreshed = true;
    };

    if (row.accessExpiresAt.getTime() - REFRESH_EARLY_MS <= now.getTime()) await refresh();

    const { timeZone } = await getProfile(userId);
    const today = todayIn(timeZone, now);
    const windows = syncWindows(
      today,
      row.lastSyncedAt == null ? null : todayIn(timeZone, row.lastSyncedAt),
    );

    let parts: RollupPart[];
    try {
      parts = await fetchParts(accessToken, windows);
    } catch (err) {
      // An access token Google refused before its time: refresh once and try again.
      if (!(err instanceof GoogleError && err.code === 'unauthorized') || refreshed) throw err;
      await refresh();
      parts = await fetchParts(accessToken, windows);
    }
    const days = mergeRollups(parts);

    await db.transaction(async (tx) => {
      const [still] = await tx
        .select({ userId: googleConnection.userId })
        .from(googleConnection)
        .where(sameGrant(userId, grant))
        .for('update');
      if (!still) return; // disconnected or reconnected meanwhile: store nothing
      // The zone is read again now, under the row lock: if the user changed it while Google
      // answered, the next 03:00 is in the new zone. A change that commits after this read
      // runs rescheduleForTimeZone, whose UPDATE waits for this lock and then moves it.
      const [zone] = await tx
        .select({ timeZone: profile.timeZone })
        .from(profile)
        .where(eq(profile.userId, userId))
        .limit(1);
      const next = nextScheduledSync(zone?.timeZone ?? timeZone, refreshExpiresAt, now);
      await upsertActivityDays(userId, days, now, tx);
      await tx
        .update(googleConnection)
        .set({ status: 'active', lastSyncedAt: now, nextSyncAt: next, lastError: null })
        .where(sameGrant(userId, grant));
    });
  } catch (err) {
    const code = errorCode(err);
    if (code === 'invalid_grant') {
      await update({ status: 'expired', lastError: null });
    } else if (err instanceof TokenDecryptError || err instanceof TokenKeyMissingError) {
      console.error('[fitbit] sync failed:', err.name);
      await update({ status: 'error', lastError: 'token' });
    } else if (code === 'no_fitbit') {
      await update({ status: 'error', lastError: 'no_fitbit' });
    } else {
      if (!(err instanceof GoogleError) || !isTransient(err.code)) {
        console.error(
          '[fitbit] sync failed:',
          err instanceof Error ? err.name : 'unknown error',
          code,
        );
      }
      const wait = BACKOFF_MS + Math.floor(Math.random() * BACKOFF_JITTER_MS);
      await update({ lastError: code, nextSyncAt: new Date(now.getTime() + wait) });
    }
  }
  return readSyncResult(userId);
}

/** The healthUserId of the user's stored connection, or null when there is none. */
export async function storedHealthUserId(userId: string): Promise<string | null> {
  const [row] = await db
    .select({ healthUserId: googleConnection.healthUserId })
    .from(googleConnection)
    .where(eq(googleConnection.userId, userId))
    .limit(1);
  return row?.healthUserId ?? null;
}

/**
 * Claims the user's row for a sync started by POST /api/activity/sync: true when no run
 * (tick or manual) started in the last 5 minutes. One conditional UPDATE.
 */
export async function claimManualSync(userId: string): Promise<boolean> {
  const claimed = await db
    .update(googleConnection)
    .set({ claimedUntil: CLAIM_UNTIL })
    .where(
      and(
        eq(googleConnection.userId, userId),
        or(isNull(googleConnection.claimedUntil), lte(googleConnection.claimedUntil, sql`now()`)),
      ),
    )
    .returning({ userId: googleConnection.userId });
  return claimed.length > 0;
}

/**
 * Stores a new connection after consent (callback). A different `healthUserId` than the stored
 * one deletes the old account's activity_day rows first and revokes the old grant; a new or
 * changed account starts with last_synced_at null (so the next sync fetches 30 days).
 * claimed_until is cleared so POST /api/activity/sync can claim the row at once, and
 * next_sync_at is 5 minutes on so the tick does not take the first sync from it.
 */
export async function saveConnection(
  userId: string,
  tokens: Tokens & { refreshToken: string },
  healthUserId: string,
  now = new Date(),
): Promise<{ changedAccount: boolean }> {
  const values = {
    healthUserId,
    googleSub: null,
    googleEmail: null,
    scopes: tokens.scope,
    refreshTokenEnc: encryptToken(tokens.refreshToken, userId),
    accessTokenEnc: encryptToken(tokens.accessToken, userId),
    accessExpiresAt: tokens.accessExpiresAt,
    refreshExpiresAt: tokens.refreshExpiresAt,
    status: 'active' as const,
    // The browser's ?connected=1 POST runs the first sync; the tick is the fallback.
    nextSyncAt: new Date(now.getTime() + FIRST_SYNC_GRACE_MS),
    claimedUntil: null,
    lastError: null,
  };
  const oldGrant = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({
        healthUserId: googleConnection.healthUserId,
        refreshTokenEnc: googleConnection.refreshTokenEnc,
        lastSyncedAt: googleConnection.lastSyncedAt,
      })
      .from(googleConnection)
      .where(eq(googleConnection.userId, userId))
      .for('update');
    const changed = existing != null && existing.healthUserId !== healthUserId;
    if (changed) await deleteActivity(userId, tx);
    const lastSyncedAt = existing && !changed ? existing.lastSyncedAt : null;
    await tx
      .insert(googleConnection)
      .values({ userId, ...values, lastSyncedAt })
      .onConflictDoUpdate({ target: googleConnection.userId, set: { ...values, lastSyncedAt } });
    return changed ? existing.refreshTokenEnc : null;
  });
  // The old account's grant is no longer used. (Never revoke on the same account: revoking
  // any token ends the whole grant, including the one just made.)
  if (oldGrant) {
    try {
      await revokeToken(decryptToken(oldGrant, userId));
    } catch (err) {
      console.warn('[fitbit] old grant not revoked:', err instanceof Error ? err.name : 'unknown');
    }
  }
  return { changedAccount: oldGrant != null };
}

/**
 * The user's stored grant (the refresh token, still encrypted), or null when there is none or
 * it cannot be read. Read before the rows go, so it can be revoked after (account deletion).
 * Never throws; a failure is logged by name only.
 */
export async function readStoredGrant(userId: string): Promise<Buffer | null> {
  try {
    const [row] = await db
      .select({ refreshTokenEnc: googleConnection.refreshTokenEnc })
      .from(googleConnection)
      .where(eq(googleConnection.userId, userId))
      .limit(1);
    return row?.refreshTokenEnc ?? null;
  } catch (err) {
    console.warn('[fitbit] revoke skipped:', err instanceof Error ? err.name : 'unknown');
    return null;
  }
}

/**
 * Revokes a grant read by readStoredGrant at Google, best effort: an unreadable token or a
 * Google failure is logged by name only (never the token) and never throws. Writes nothing.
 */
export async function revokeStoredGrant(userId: string, refreshTokenEnc: Buffer): Promise<void> {
  try {
    await revokeToken(decryptToken(refreshTokenEnc, userId));
  } catch (err) {
    console.warn('[fitbit] revoke skipped:', err instanceof Error ? err.name : 'unknown');
  }
}

/**
 * Revokes the user's Health grant at Google now, best effort (disconnect: before the rows go).
 * Never throws.
 */
export async function revokeGrant(userId: string): Promise<void> {
  const grant = await readStoredGrant(userId);
  if (grant) await revokeStoredGrant(userId, grant);
}

/**
 * Disconnects the user's Google account: revokes the grant at Google (best effort), then in one
 * transaction deletes the connection and every activity_day row of the user. Idempotent.
 */
export async function disconnect(userId: string): Promise<{ deletedDays: number }> {
  await revokeGrant(userId);
  const deletedDays = await db.transaction(async (tx) => {
    await tx.delete(googleConnection).where(eq(googleConnection.userId, userId));
    return deleteActivity(userId, tx);
  });
  return { deletedDays };
}
