import { TZDate } from '@date-fns/tz';
import { and, eq, isNotNull, isNull, lte, or, sql } from 'drizzle-orm';
import {
  mergeRollups,
  parseRollups,
  RollupParseError,
  type RollupPart,
} from '@/modules/activity/rollup';
import {
  HealthParseError,
  parseHrv,
  parseRestingHr,
  parseSleep,
  type SleepValues,
} from '@/modules/activity/health';
import { ROLLUP_TYPES } from '@/modules/activity/schema';
import { grantsOf, HEART_SCOPE, SLEEP_SCOPE } from '@/modules/activity/scopes';
import type { ActivitySyncResult, HealthDayValues } from '@/modules/activity/types';
import { addDays, todayIn } from '@/modules/today/dates';
import { db } from '../db';
import { googleConnection, profile } from '../db/schema';
import {
  clearHealthValues,
  deleteActivity,
  deleteHealth,
  deleteHealthColumns,
  upsertActivityDays,
  upsertHealthDays,
} from '../data/activity';
import type { Q } from '../data/lifts';
import { getProfile } from '../data/profile';
import {
  dailyRollUp,
  GoogleError,
  isTransient,
  readHrv,
  readRestingHr,
  readSleep,
} from './health-client';
import { refreshAccessToken, revokeToken, type Tokens } from './oauth';
import {
  decryptToken,
  encryptToken,
  TokenDecryptError,
  TokenKeyMissingError,
} from './token-cipher';
import { syncWorkoutHeart } from './workout-heart';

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

type HealthGroup = 'sleep' | 'heart';
const HEALTH_GROUPS: readonly HealthGroup[] = ['sleep', 'heart'];
const GROUP_SCOPE: Record<HealthGroup, string> = { sleep: SLEEP_SCOPE, heart: HEART_SCOPE };
const SLEEP_KEYS = [
  'sleepMin',
  'inBedMin',
  'deepMin',
  'lightMin',
  'remMin',
  'awakeMin',
  'sleepStart',
  'sleepEnd',
] as const satisfies readonly (keyof HealthDayValues)[];

type HeartDays = Record<string, Pick<HealthDayValues, 'restingHr' | 'hrvMs'>>;

/**
 * One optional group's read: its days, or why there are none this run. 'withdrawn' is a 403
 * that says the scope is missing; 'failed' is any other 403 or a response we could not read
 * (`code` names it, for the log). Other errors (429, 5xx, 401, no_fitbit) are thrown: the whole
 * sync fails as in M3.
 */
type GroupRead<T> =
  | { ok: true; days: T }
  | { ok: false; reason: 'withdrawn' }
  | { ok: false; reason: 'failed'; code: 'parse' | 'forbidden' };

async function readGroup<T>(read: () => Promise<T>): Promise<GroupRead<T>> {
  try {
    return { ok: true, days: await read() };
  } catch (err) {
    if (err instanceof GoogleError && err.code === 'permission_denied') {
      return { ok: false, reason: 'withdrawn' };
    }
    if (err instanceof GoogleError && err.code === 'forbidden') {
      return { ok: false, reason: 'failed', code: 'forbidden' };
    }
    if (err instanceof HealthParseError || (err instanceof GoogleError && err.code === 'parse')) {
      return { ok: false, reason: 'failed', code: 'parse' };
    }
    throw err;
  }
}

type HealthReads = {
  sleep: GroupRead<Record<string, SleepValues>> | null;
  heart: GroupRead<HeartDays> | null;
};

/** Logs how many points of a group did not fit the expected shape (a count, never values). */
const logSkipped = (group: HealthGroup, skipped: number) => {
  if (skipped > 0) console.warn(`[fitbit] ${group}: ${skipped} points skipped`);
};

/**
 * Sleep and heart for the same windows as activity, each only when its scope is granted (null:
 * not read). Sleep pages of every window are joined into one response, so parseSleep picks a
 * night's main session across them.
 */
async function fetchHealth(
  accessToken: string,
  windows: [string, string][],
  scopes: string,
  timeZone: string,
): Promise<HealthReads> {
  const grants = grantsOf(scopes);
  const [sleep, heart] = await Promise.all([
    grants.sleep
      ? readGroup(async () => {
          const dataPoints: unknown[] = [];
          for (const [start, end] of windows) {
            dataPoints.push(...(await readSleep(accessToken, start, end)).dataPoints);
          }
          return parseSleep({ dataPoints }, timeZone, (n) => logSkipped('sleep', n));
        })
      : null,
    grants.heart
      ? readGroup(async () => {
          const days: HeartDays = {};
          let skipped = 0;
          const count = (n: number) => (skipped += n);
          for (const [start, end] of windows) {
            const [rhr, hrv] = await Promise.all([
              readRestingHr(accessToken, start, end),
              readHrv(accessToken, start, end),
            ]);
            for (const [date, v] of Object.entries(parseRestingHr(rhr, count))) {
              days[date] = { ...days[date], restingHr: v };
            }
            for (const [date, v] of Object.entries(parseHrv(hrv, count))) {
              days[date] = { ...days[date], hrvMs: v };
            }
          }
          logSkipped('heart', skipped);
          return days;
        })
      : null,
  ]);
  return { sleep, heart };
}

/** The space-separated `scopes` without `scope`. */
const withoutScope = (scopes: string, scope: string) =>
  scopes
    .split(/\s+/)
    .filter((s) => s && s !== scope)
    .join(' ');

/**
 * Stores what the health reads gave, inside the sync's transaction (row locked). A group whose
 * scope was withdrawn (a 403 saying so, or a refresh that no longer lists it) leaves the stored
 * scopes and its columns are cleared. A group read in full replaces its values in the fetched
 * range: dates Google no longer returns get null. A group that failed keeps what is stored (its
 * days are fetched again next run) and is logged by name and code. Returns the scopes to store.
 */
async function storeHealth(
  userId: string,
  reads: HealthReads,
  withdrawn: ReadonlySet<HealthGroup>,
  scopes: string,
  range: [string, string],
  now: Date,
  tx: Q,
): Promise<string> {
  const days: Record<string, Partial<HealthDayValues>> = {};
  const [from, to] = range;
  const datesWith = (d: Record<string, Partial<HealthDayValues>>, k: keyof HealthDayValues) =>
    Object.keys(d).filter((date) => d[date][k] != null);
  for (const group of HEALTH_GROUPS) {
    const read = reads[group];
    if (withdrawn.has(group) || (read && !read.ok && read.reason === 'withdrawn')) {
      scopes = withoutScope(scopes, GROUP_SCOPE[group]);
      await deleteHealthColumns(userId, group, tx);
      continue;
    }
    if (read == null) continue;
    if (!read.ok) {
      console.warn(`[fitbit] sync: ${group} read failed (${read.code})`);
      continue;
    }
    if (group === 'sleep') {
      await clearHealthValues(userId, SLEEP_KEYS, from, to, Object.keys(read.days), tx);
    } else {
      for (const k of ['restingHr', 'hrvMs'] as const) {
        await clearHealthValues(userId, [k], from, to, datesWith(read.days, k), tx);
      }
    }
    for (const [date, v] of Object.entries(read.days)) days[date] = { ...days[date], ...v };
  }
  await upsertHealthDays(userId, days, now, tx);
  return scopes;
}

/** Only this grant's row: a disconnect or reconnect while we worked makes the write a no-op. */
const sameGrant = (userId: string, refreshTokenEnc: Buffer) =>
  and(eq(googleConnection.userId, userId), eq(googleConnection.refreshTokenEnc, refreshTokenEnc));

/** When a run that failed may retry: 15 min plus up to 5 min of jitter. */
const backoffFrom = (now: Date) =>
  new Date(now.getTime() + BACKOFF_MS + Math.floor(Math.random() * BACKOFF_JITTER_MS));

const errorCode = (err: unknown): string => {
  if (err instanceof GoogleError) return err.code;
  if (err instanceof RollupParseError) return 'parse';
  return 'failed';
};

/**
 * Syncs the user's Fitbit days (spec §2): refreshes the access token when it expires within
 * 60 s, fetches the four types (the last 30 days on a first sync, else from the day before the
 * last sync, or yesterday if earlier, to today; see syncWindows), upserts activity_day and
 * schedules the next 03:00. A dead refresh token (or refresh_expires_at passed, checked without
 * calling Google) → 'expired'; 429 / 5xx → keep data, set last_error, retry after 15 min. Never
 * throws for a Google failure.
 *
 * M6 (spec m6-sleep-heart §3): in the same windows, sleep when the sleep scope is granted and
 * resting HR + HRV when the heart scope is, upserted to health_day. A 403 on a group means its
 * scope was withdrawn at Google: the scope leaves `scopes` and the group's columns are cleared
 * in the same transaction; the rest of the sync stands. So does a refresh whose `scope` no
 * longer lists the group. A group that fails otherwise (another 403, a response that does not
 * parse) is logged and keeps its stored days; activity and the other group are stored and the
 * sync succeeds. Within the fetched range, a date a group read no longer returns is cleared.
 *
 * M8: once those days are stored, the heart rate of recent workouts is read (workout-heart.ts)
 * while the heart scope is granted. Whatever goes wrong there leaves this sync's result as it is.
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
    // The scopes the health reads go by; a refresh that no longer lists a group withdraws it.
    let readScopes = row.scopes;
    const withdrawn = new Set<HealthGroup>();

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
      if (t.scope) {
        const granted = grantsOf(t.scope);
        for (const group of HEALTH_GROUPS) {
          if (grantsOf(readScopes)[group] && !granted[group]) {
            withdrawn.add(group);
            readScopes = withoutScope(readScopes, GROUP_SCOPE[group]);
          }
        }
      }
    };

    if (row.accessExpiresAt.getTime() - REFRESH_EARLY_MS <= now.getTime()) await refresh();

    const { timeZone } = await getProfile(userId);
    const today = todayIn(timeZone, now);
    const windows = syncWindows(
      today,
      row.lastSyncedAt == null ? null : todayIn(timeZone, row.lastSyncedAt),
    );

    const fetchAll = async () => ({
      parts: await fetchParts(accessToken, windows),
      health: await fetchHealth(accessToken, windows, readScopes, timeZone),
    });
    let fetched: Awaited<ReturnType<typeof fetchAll>>;
    try {
      fetched = await fetchAll();
    } catch (err) {
      // An access token Google refused before its time: refresh once and try again.
      if (!(err instanceof GoogleError && err.code === 'unauthorized') || refreshed) throw err;
      await refresh();
      fetched = await fetchAll();
    }
    const days = mergeRollups(fetched.parts);

    /** Locks this grant's row until the transaction ends; null when it is gone. */
    const lockGrant = async (tx: Q) => {
      const [still] = await tx
        .select({ scopes: googleConnection.scopes })
        .from(googleConnection)
        .where(sameGrant(userId, grant))
        .for('update');
      return still ?? null;
    };

    const storedScopes = await db.transaction(async (tx) => {
      const still = await lockGrant(tx);
      if (!still) return null; // disconnected or reconnected meanwhile: store nothing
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
      // A sleep or heart group that failed does not hold the sync back: its days are fetched
      // again next run (the window starts the day before the last sync).
      const scopes = await storeHealth(
        userId,
        fetched.health,
        withdrawn,
        still.scopes,
        [windows[0][0], windows[windows.length - 1][1]],
        now,
        tx,
      );
      const set: Partial<Connection> = {
        status: 'active',
        lastSyncedAt: now,
        nextSyncAt: next,
        lastError: null,
      };
      if (scopes !== still.scopes) set.scopes = scopes;
      await tx.update(googleConnection).set(set).where(sameGrant(userId, grant));
      return scopes;
    });

    if (storedScopes != null && grantsOf(storedScopes).heart) {
      await syncWorkoutHeart({
        userId,
        accessToken,
        now,
        lockHeartGrant: async (tx) => {
          const still = await lockGrant(tx);
          return still != null && grantsOf(still.scopes).heart;
        },
        dropHeartScope: async (tx) => {
          const still = await lockGrant(tx);
          if (!still) return;
          await deleteHealthColumns(userId, 'heart', tx);
          await tx
            .update(googleConnection)
            .set({ scopes: withoutScope(still.scopes, HEART_SCOPE) })
            .where(sameGrant(userId, grant));
        },
      });
    }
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
      await update({ lastError: code, nextSyncAt: backoffFrom(now) });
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
 * one deletes the old account's activity_day, health_day and workout_heart rows first and
 * revokes the old grant; the same account keeps its days, except a sleep or heart group it no
 * longer granted (and a group it newly granted resets last_synced_at, for a 30-day first fetch); a new or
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
        scopes: googleConnection.scopes,
      })
      .from(googleConnection)
      .where(eq(googleConnection.userId, userId))
      .for('update');
    const changed = existing != null && existing.healthUserId !== healthUserId;
    let gained = false;
    if (changed) {
      await deleteActivity(userId, tx);
      await deleteHealth(userId, tx);
    } else if (existing) {
      // The same account re-consented without a group it had: that group's data goes too.
      // With a group it did not have ("Add sleep and heart rate", "Allow"): the next sync
      // fetches 30 days, so that group starts with the same history as activity.
      const granted = grantsOf(tokens.scope);
      const had = grantsOf(existing.scopes);
      if (!granted.sleep) await deleteHealthColumns(userId, 'sleep', tx);
      if (!granted.heart) await deleteHealthColumns(userId, 'heart', tx);
      gained = (granted.sleep && !had.sleep) || (granted.heart && !had.heart);
    }
    const lastSyncedAt = existing && !changed && !gained ? existing.lastSyncedAt : null;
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
 * transaction deletes the connection, every activity_day and health_day row and the heart rate of
 * every workout of the user (the workouts stay). Idempotent. `deletedDays` counts activity_day
 * rows.
 */
export async function disconnect(userId: string): Promise<{ deletedDays: number }> {
  await revokeGrant(userId);
  const deletedDays = await db.transaction(async (tx) => {
    await tx.delete(googleConnection).where(eq(googleConnection.userId, userId));
    await deleteHealth(userId, tx);
    return deleteActivity(userId, tx);
  });
  return { deletedDays };
}
