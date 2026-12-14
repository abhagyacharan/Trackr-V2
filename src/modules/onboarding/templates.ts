// Split templates for 0j "Pick a split" (spec m1-core-loop §2). Each is the ordered rotation
// of days applied by saveOnboarding; exercises are catalogue keys, adopted when applied.

export type TemplateKey = 'full_body' | 'upper_lower' | 'ppl' | 'bro' | 'empty';

export type TemplateDay = {
  name: string;
  isRest: boolean;
  /** Catalogue keys (src/modules/exercises/catalog.ts), in order. Empty on Rest entries. */
  exercises: readonly string[];
};

const REST: TemplateDay = { name: 'Rest', isRest: true, exercises: [] };

const train = (name: string, exercises: string[]): TemplateDay => ({
  name,
  isRest: false,
  exercises,
});

const UPPER = train('Upper', [
  'bench-press',
  'barbell-row',
  'overhead-press',
  'lat-pulldown',
  'barbell-curl',
  'triceps-pushdown',
]);
const LOWER = train('Lower', [
  'back-squat',
  'romanian-deadlift',
  'leg-press',
  'lying-leg-curl',
  'standing-calf-raise',
]);

export const TEMPLATES: Record<TemplateKey, readonly TemplateDay[]> = {
  full_body: [
    train('Full body A', ['back-squat', 'bench-press', 'barbell-row', 'overhead-press', 'plank']),
    train('Full body B', [
      'romanian-deadlift',
      'incline-dumbbell-press',
      'lat-pulldown',
      'lateral-raise',
      'barbell-curl',
    ]),
    REST,
  ],
  upper_lower: [UPPER, LOWER, REST, UPPER, LOWER, REST],
  ppl: [
    train('Push', [
      'bench-press',
      'overhead-press',
      'incline-dumbbell-press',
      'lateral-raise',
      'triceps-pushdown',
    ]),
    train('Pull', ['pull-up', 'barbell-row', 'lat-pulldown', 'face-pull', 'barbell-curl']),
    train('Legs', [
      'back-squat',
      'romanian-deadlift',
      'leg-press',
      'lying-leg-curl',
      'standing-calf-raise',
    ]),
    REST,
  ],
  bro: [
    train('Chest', [
      'bench-press',
      'incline-dumbbell-press',
      'cable-fly',
      'chest-dip',
      'machine-chest-press',
    ]),
    train('Back', ['deadlift', 'pull-up', 'barbell-row', 'lat-pulldown', 'seated-cable-row']),
    train('Shoulders', [
      'overhead-press',
      'dumbbell-shoulder-press',
      'lateral-raise',
      'rear-delt-fly',
      'face-pull',
    ]),
    train('Arms', [
      'barbell-curl',
      'hammer-curl',
      'skull-crusher',
      'triceps-pushdown',
      'preacher-curl',
      'rope-pushdown',
    ]),
    train('Legs', [
      'back-squat',
      'leg-press',
      'romanian-deadlift',
      'leg-extension',
      'lying-leg-curl',
      'standing-calf-raise',
    ]),
    REST,
  ],
  empty: [],
};

/** The template 0j suggests for a number of training days a week: 1–3 Full body, 4 Upper/Lower, 5–7 PPL. */
export function suggestTemplate(daysPerWeek: number): Exclude<TemplateKey, 'empty'> {
  if (daysPerWeek <= 3) return 'full_body';
  if (daysPerWeek === 4) return 'upper_lower';
  return 'ppl';
}
