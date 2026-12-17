// Inputs and error copy of the settings actions (src/modules/settings/actions.ts). Client-safe,
// so 4a and 4i can check a value before sending it and recognise the errors.
import { z } from 'zod';
import { isTimeZone } from '@/lib/time-zone';

/** Area/Location as IANA writes it: each part starts with a capital (no offsets, no `EST`). */
const AREA_LOCATION = /^[A-Z][A-Za-z_]*(\/[A-Z][A-Za-z0-9_+-]*)+$/;

/**
 * True for an IANA zone name spelled as IANA spells it: `UTC`, or Area/Location that this
 * runtime knows. Refuses offsets (`+05:00`), abbreviations (`EST`, `GMT`, `EST5EDT`) and a known
 * name in another case (`Europe/LONDON`, `europe/london`), so what is stored is the canonical
 * spelling. Not a membership check against Intl.supportedValuesOf: runtimes disagree on which
 * of two linked names is listed (Node lists Asia/Calcutta, Safari and Firefox Asia/Kolkata), and
 * TimeZoneSheet offers the browser's list and the device's own zone.
 */
export function isIanaTimeZone(s: string): boolean {
  if (s === 'UTC') return true;
  if (s.length > 64 || !AREA_LOCATION.test(s) || !isTimeZone(s)) return false;
  // The runtime's own name for it differs only in case: the input is not the IANA spelling.
  const resolved = new Intl.DateTimeFormat('en-US', { timeZone: s }).resolvedOptions().timeZone;
  return resolved === s || resolved.toLowerCase() !== s.toLowerCase();
}

/** 4a preferences: at least one of units, time zone (IANA) and gym days per week (1..7). */
export const UpdatePreferencesInput = z
  .object({
    units: z.enum(['kg', 'lb']).optional(),
    timeZone: z.string().refine(isIanaTimeZone).optional(),
    daysPerWeek: z.number().int().min(1).max(7).optional(),
  })
  .refine((v) => v.units != null || v.timeZone != null || v.daysPerWeek != null, {
    message: 'Nothing to change',
  });

/** 4i: the email typed to confirm (compared trimmed and ignoring case). */
export const DeleteAccountInput = z.object({ confirmEmail: z.string().max(320) });

/** Trimmed and lower-cased, as 4i compares the typed email with the account's. */
export const normalEmail = (s: string) => s.trim().toLowerCase();

/** True when the typed email names this account (4i enables Delete forever on it). */
export const emailMatches = (typed: string, accountEmail: string) =>
  normalEmail(typed) !== '' && normalEmail(typed) === normalEmail(accountEmail);

/** Where the client goes after a delete (it wipes IndexedDB first). */
export const DELETED_REDIRECT = '/?deleted=1' as const;

/** The errors the settings actions return besides GUARD_ERRORS (copy for the user). */
export const SETTINGS_ERRORS = {
  /** deleteAccount: the typed email is not the account's. */
  emailMismatch: "That isn't this account's email.",
} as const;
