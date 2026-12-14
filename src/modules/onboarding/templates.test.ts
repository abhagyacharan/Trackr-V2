import { describe, expect, it } from 'vitest';
import { catalogExercise } from '@/modules/exercises/catalog';
import { TEMPLATES, suggestTemplate, type TemplateKey } from './templates';

const names = (k: TemplateKey) => TEMPLATES[k].map((d) => d.name);

describe('TEMPLATES', () => {
  it('has the agreed days in order', () => {
    expect(names('full_body')).toEqual(['Full body A', 'Full body B', 'Rest']);
    expect(names('upper_lower')).toEqual(['Upper', 'Lower', 'Rest', 'Upper', 'Lower', 'Rest']);
    expect(names('ppl')).toEqual(['Push', 'Pull', 'Legs', 'Rest']);
    expect(names('bro')).toEqual(['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Rest']);
    expect(TEMPLATES.empty).toEqual([]);
  });

  it('uses only catalogue keys, 4–6 distinct ones on a training day and none on a Rest entry', () => {
    for (const days of Object.values(TEMPLATES)) {
      for (const d of days) {
        expect(d.name.length).toBeGreaterThan(0);
        expect(d.name.length).toBeLessThanOrEqual(30);
        if (d.isRest) {
          expect(d.name).toBe('Rest');
          expect(d.exercises).toEqual([]);
          continue;
        }
        expect(d.exercises.length).toBeGreaterThanOrEqual(4);
        expect(d.exercises.length).toBeLessThanOrEqual(6);
        expect(new Set(d.exercises).size).toBe(d.exercises.length);
        for (const key of d.exercises) expect(catalogExercise(key), key).toBeDefined();
      }
    }
  });
});

describe('suggestTemplate', () => {
  it('suggests from days a week: 2–3 Full body, 4 Upper/Lower, 5–6 PPL', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map(suggestTemplate)).toEqual([
      'full_body',
      'full_body',
      'full_body',
      'upper_lower',
      'ppl',
      'ppl',
      'ppl',
    ]);
  });
});
