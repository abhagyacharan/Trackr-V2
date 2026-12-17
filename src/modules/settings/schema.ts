// Inputs and error copy of the settings actions (src/modules/settings/actions.ts). Client-safe,
// so 4a and 4i can check a value before sending it and recognise the errors.
import { z } from 'zod';
import { isTimeZone } from '@/lib/time-zone';

/** 4a preferences: at least one of units, time zone (IANA) and gym days per week (1..7). */
export const UpdatePreferencesInput = z
  .object({
    units: z.enum(['kg', 'lb']).optional(),
    timeZone: z.string().refine(isTimeZone).optional(),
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
