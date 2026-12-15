import { TEMPLATES, type TemplateDay } from '@/modules/onboarding/templates';
import type { SplitEditorDto } from '@/modules/split/types';

/** True when the split is exactly what the template would make (day names, Rest entries, exercises in order). */
export function splitMatchesTemplate(
  dto: SplitEditorDto,
  template: readonly TemplateDay[],
): boolean {
  return (
    dto.days.length === template.length &&
    dto.days.every((d, i) => {
      const t = template[i]!;
      return (
        d.name === t.name &&
        d.isRest === t.isRest &&
        d.exercises.length === t.exercises.length &&
        d.exercises.every((e, j) => e.catalogKey === t.exercises[j])
      );
    })
  );
}

/**
 * The split has been edited since a template made it: it has days and matches no template.
 * Picking a template again then replaces the edits, so 0j asks first.
 */
export function splitHasEdits(dto: SplitEditorDto): boolean {
  if (dto.days.length === 0) return false;
  return !Object.values(TEMPLATES).some((t) => splitMatchesTemplate(dto, t));
}
