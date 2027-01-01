// Zod for M8 workouts: the `workout.upsert` body (src/modules/sync/schema.ts) and the list's
// cursor. Client-safe.
import { z } from 'zod';
import { WORKOUT_KINDS } from './types';

export const MAX_PAUSES = 200;

/** ISO 8601 with an offset or Z, like a set's loggedAt. */
const Instant = z.iso.datetime({ offset: true });

const ms = (iso: string) => Date.parse(iso);

/** In order, not overlapping, none ending before it starts; only the last can be open. */
function pausesInOrder(pauses: { from: string; to: string | null }[]): boolean {
  return pauses.every((p, i) => {
    if (p.to === null) return i === pauses.length - 1;
    if (ms(p.to) < ms(p.from)) return false;
    const next = pauses[i + 1];
    return !next || ms(next.from) >= ms(p.to);
  });
}

/**
 * The whole state of a workout. Only broken input is refused here; the server clips pauses to
 * the workout, closes an open one at the finish and caps the finish at 24 hours.
 */
export const WorkoutInput = z
  .object({
    id: z.uuidv7(),
    kind: z.enum(WORKOUT_KINDS),
    startedAt: Instant,
    endedAt: Instant.nullable(),
    pauses: z
      .array(z.object({ from: Instant, to: Instant.nullable() }))
      .max(MAX_PAUSES)
      .refine(pausesInOrder, 'pauses out of order'),
  })
  .refine((w) => w.endedAt === null || ms(w.endedAt) >= ms(w.startedAt), 'ends before it starts');
export type WorkoutInput = z.infer<typeof WorkoutInput>;

/**
 * GET /api/workouts `before`: the last row's startedAt, plus `_<id>` in the cursors the server
 * makes, so two workouts that share a start are neither skipped nor repeated. Clients pass
 * `next` back as it is.
 */
export const WorkoutCursor = z
  .string()
  .max(100)
  .transform((s, ctx) => {
    const at = s.indexOf('_');
    const startedAt = Instant.safeParse(at < 0 ? s : s.slice(0, at));
    const id = at < 0 ? null : z.uuid().safeParse(s.slice(at + 1));
    if (!startedAt.success || id?.success === false) {
      ctx.addIssue({ code: 'custom', message: 'bad cursor' });
      return z.NEVER;
    }
    return { startedAt: new Date(startedAt.data), id: id?.data ?? null };
  });
export type WorkoutCursor = z.infer<typeof WorkoutCursor>;

export const cursorOf = (w: { startedAt: string; id: string }) => `${w.startedAt}_${w.id}`;
