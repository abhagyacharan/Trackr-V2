import { describe, expect, it } from 'vitest';
import { TEMPLATES, type TemplateKey } from '@/modules/onboarding/templates';
import type { SplitEditorDto } from '@/modules/split/types';
import { splitHasEdits, splitMatchesTemplate } from './template-match';

/** What saveOnboarding makes from a template. */
function applied(key: TemplateKey): SplitEditorDto {
  return {
    days: TEMPLATES[key].map((d, position) => ({
      id: `d${position}`,
      name: d.name,
      isRest: d.isRest,
      position,
      exercises: d.exercises.map((k) => ({
        id: `e-${k}`,
        name: k,
        muscle: null,
        subgroup: null,
        kind: 'weights' as const,
        perDumbbell: false,
        catalogKey: k,
      })),
    })),
    custom: [],
  };
}

describe('splitHasEdits', () => {
  it('is false for an empty split and for every untouched template', () => {
    expect(splitHasEdits({ days: [], custom: [] })).toBe(false);
    for (const key of Object.keys(TEMPLATES) as TemplateKey[]) {
      expect(splitMatchesTemplate(applied(key), TEMPLATES[key])).toBe(true);
      expect(splitHasEdits(applied(key))).toBe(false);
    }
  });

  it('is true after a rename, a removed exercise, a reorder or an added day', () => {
    const renamed = applied('ppl');
    renamed.days[0]!.name = 'Chest day';
    expect(splitHasEdits(renamed)).toBe(true);

    const removed = applied('ppl');
    removed.days[1]!.exercises.pop();
    expect(splitHasEdits(removed)).toBe(true);

    const reordered = applied('ppl');
    reordered.days[0]!.exercises.reverse();
    expect(splitHasEdits(reordered)).toBe(true);

    const extra = applied('full_body');
    extra.days.push({ ...extra.days[2]!, id: 'x', position: 3 });
    expect(splitHasEdits(extra)).toBe(true);
  });

  it('is true for a custom exercise (no catalogue key)', () => {
    const custom = applied('ppl');
    custom.days[0]!.exercises[0] = { ...custom.days[0]!.exercises[0]!, catalogKey: null };
    expect(splitHasEdits(custom)).toBe(true);
  });
});
