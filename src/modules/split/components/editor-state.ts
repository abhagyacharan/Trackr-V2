import type { SplitEditorDto } from '@/modules/split/types';

// Pure changes to the split editor's state, applied at once (optimistic) while the server action
// runs. The server's answer (the whole SplitEditorDto) replaces the result when it arrives.

/** A copy of `list` with the item at `from` moved to `to` (both clamped to the list). */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  if (from < 0 || from >= next.length) return next;
  const target = Math.max(0, Math.min(next.length - 1, to));
  const [item] = next.splice(from, 1);
  next.splice(target, 0, item!);
  return next;
}

/** `list` with the item whose id is `id` moved one place up (-1) or down (1); unchanged at an edge. */
export function moveById<T extends { id: string }>(
  list: readonly T[],
  id: string,
  delta: -1 | 1,
): T[] {
  const from = list.findIndex((x) => x.id === id);
  if (from < 0) return [...list];
  return moveItem(list, from, from + delta);
}

/** True when the item can move that way (not already first or last). */
export function canMove(list: readonly { id: string }[], id: string, delta: -1 | 1): boolean {
  const i = list.findIndex((x) => x.id === id);
  return i >= 0 && i + delta >= 0 && i + delta < list.length;
}

const renumber = (days: SplitEditorDto['days']): SplitEditorDto['days'] =>
  days.map((d, position) => ({ ...d, position }));

export function renameDayIn(dto: SplitEditorDto, id: string, name: string): SplitEditorDto {
  return { ...dto, days: dto.days.map((d) => (d.id === id ? { ...d, name } : d)) };
}

export function removeDayIn(dto: SplitEditorDto, id: string): SplitEditorDto {
  return { ...dto, days: renumber(dto.days.filter((d) => d.id !== id)) };
}

/** `ids` is the new order; ids that are not in the split are ignored, missing ones keep their place at the end. */
export function reorderDaysIn(dto: SplitEditorDto, ids: readonly string[]): SplitEditorDto {
  const byId = new Map(dto.days.map((d) => [d.id, d]));
  const ordered = ids.flatMap((id) => {
    const d = byId.get(id);
    return d ? [d] : [];
  });
  const rest = dto.days.filter((d) => !ids.includes(d.id));
  return { ...dto, days: renumber([...ordered, ...rest]) };
}

export function removeExerciseIn(
  dto: SplitEditorDto,
  dayId: string,
  exerciseId: string,
): SplitEditorDto {
  return {
    ...dto,
    days: dto.days.map((d) =>
      d.id === dayId ? { ...d, exercises: d.exercises.filter((e) => e.id !== exerciseId) } : d,
    ),
  };
}

export function reorderExercisesIn(
  dto: SplitEditorDto,
  dayId: string,
  ids: readonly string[],
): SplitEditorDto {
  return {
    ...dto,
    days: dto.days.map((d) => {
      if (d.id !== dayId) return d;
      const byId = new Map(d.exercises.map((e) => [e.id, e]));
      const ordered = ids.flatMap((id) => {
        const e = byId.get(id);
        return e ? [e] : [];
      });
      return { ...d, exercises: [...ordered, ...d.exercises.filter((e) => !ids.includes(e.id))] };
    }),
  };
}
