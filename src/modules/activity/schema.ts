import { z } from 'zod';

// Zod schemas for the Google Health API v4 `dataPoints:dailyRollUp` responses (shapes from the
// spike, decisions 2026-12-14). int64 values come as strings; kcal as a float. Unknown fields
// are ignored, so a new field from Google does not break the sync.

export const ROLLUP_TYPES = ['steps', 'active-minutes', 'total-calories', 'distance'] as const;
export type RollupType = (typeof ROLLUP_TYPES)[number];

/** An int64 as Google sends it (a decimal string), or a plain number; non-negative. */
const int64 = z.union([
  z.string().regex(/^\d+$/).transform(Number),
  z.number().int().nonnegative(),
]);

/** A float (kcal), as a number or a numeric string; non-negative. */
const float = z.union([
  z
    .string()
    .regex(/^\d+(\.\d+)?([eE][+-]?\d+)?$/)
    .transform(Number),
  z.number().nonnegative(),
]);

export const civilDateSchema = z.object({
  year: z.number().int().min(1970).max(9999),
  month: z.number().int().min(1).max(12),
  day: z.number().int().min(1).max(31),
});

export const rollupPointSchema = z.object({
  civilStartTime: z.object({ date: civilDateSchema }),
  steps: z.object({ countSum: int64.optional() }).optional(),
  activeMinutes: z
    .object({
      activeMinutesRollupByActivityLevel: z
        .array(z.object({ activityLevel: z.string(), activeMinutesSum: int64.optional() }))
        .optional(),
    })
    .optional(),
  totalCalories: z.object({ kcalSum: float.optional() }).optional(),
  distance: z.object({ millimetersSum: int64.optional() }).optional(),
});

export type RollupPoint = z.infer<typeof rollupPointSchema>;

/** A whole response; Google leaves the array out when no day in the range has data. */
export const rollupResponseSchema = z.object({
  rollupDataPoints: z.array(rollupPointSchema).optional().default([]),
});
