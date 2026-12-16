// Types of the offline store (spec m1-core-loop §3). Everything here is saved in IndexedDB,
// per user, so it must stay structured-clone friendly (plain objects, no class instances).
import type { Mutation } from '@/modules/sync/schema';
import type { PrKind, TodayBootstrap } from '@/modules/today/types';

export type SetUpsertMutation = Extract<Mutation, { type: 'set.upsert' }>;

/** A mutation waiting to be sent to POST /api/sync, in queue order (`seq`). */
export type QueueItem = {
  /** The mutation's id (`mutation.mid`), also the IndexedDB key. */
  mid: string;
  /** Queue order: lower goes first. */
  seq: number;
  mutation: Mutation;
  /** How many times it was sent without an answer (network error, 5xx, 429, server stop). */
  attempts: number;
};

/** A set.upsert the server rejected: shown as "sync failed" on the set, with Retry. */
export type FailedItem = {
  /** The rejected mutation's mid (IndexedDB key). */
  mid: string;
  mutation: SetUpsertMutation;
  /** The server's SyncError ('not_found', 'invalid_date', ...). */
  error: string;
  /**
   * Set when the set's exercise was a catalogue adoption the server refused with
   * `exercise_exists` and the user's own exercise of that name was not found yet: Retry
   * points the set at it once a fresh /api/today lists it.
   */
  adopt?: { id: string; catalogKey: string };
};

/**
 * The last answer of a read the client keeps for offline (2a, 2b): `progress`, or
 * `lift:<exerciseId>:<range>` (the first page only).
 */
export type CacheRecord = { key: string; data: unknown; fetchedAt: string };

/** The last /api/today answer for a date. */
export type BootstrapRecord = { date: string; data: TodayBootstrap; fetchedAt: string };

export type PrPreview = { prKind: PrKind | null; firstLog: boolean };

export type TodayStatus = 'loading' | 'ready' | 'offline' | 'error';

export type LogSetInput = {
  /** The user's exercise; or give `catalogKey` to log a catalogue exercise not adopted yet. */
  exerciseId?: string;
  catalogKey?: string;
  /** Floating date, YYYY-MM-DD. */
  date: string;
  weightG: number;
  reps: number;
  /** Edit this set when given; a new set otherwise. */
  id?: string;
};

export type LogSetResult = { id: string; preview: PrPreview };
