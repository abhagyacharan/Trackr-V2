// The built-in exercise catalogue (architecture.md "Exercise catalogue"). It ships in the code,
// not a table, so 1d works offline. The first set logged on one copies it into the user's own
// `exercise` rows (`exercise.adopt`, with `catalog_key` = `key`). Keys are stable: never
// rename or reuse one; add new entries at the end of their muscle's block.

export type Muscle = 'chest' | 'back' | 'shoulders' | 'arms' | 'legs' | 'core';
export type ExerciseKind = 'weights' | 'bodyweight';

export type CatalogExercise = {
  key: string;
  name: string;
  kind: ExerciseKind;
  /** Logged per dumbbell, as printed on it ("kg each"). */
  perDumbbell: boolean;
  muscle: Muscle;
};

export const MUSCLES: readonly Muscle[] = ['chest', 'back', 'shoulders', 'arms', 'legs', 'core'];

/** The key used to compare exercise names: trimmed, inner spaces collapsed, lower case. */
export function nameKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

type Row = [key: string, name: string, kind?: 'w' | 'bw' | 'db'];

// 'w' weights (default), 'bw' bodyweight, 'db' weights logged per dumbbell.
const BY_MUSCLE: Record<Muscle, Row[]> = {
  chest: [
    ['bench-press', 'Bench press'],
    ['incline-bench-press', 'Incline bench press'],
    ['decline-bench-press', 'Decline bench press'],
    ['dumbbell-bench-press', 'Dumbbell bench press', 'db'],
    ['incline-dumbbell-press', 'Incline dumbbell press', 'db'],
    ['decline-dumbbell-press', 'Decline dumbbell press', 'db'],
    ['dumbbell-fly', 'Dumbbell fly', 'db'],
    ['incline-dumbbell-fly', 'Incline dumbbell fly', 'db'],
    ['dumbbell-squeeze-press', 'Dumbbell squeeze press', 'db'],
    ['dumbbell-pullover', 'Dumbbell pullover'],
    ['cable-fly', 'Cable fly'],
    ['low-to-high-cable-fly', 'Low-to-high cable fly'],
    ['high-to-low-cable-fly', 'High-to-low cable fly'],
    ['pec-deck', 'Pec deck'],
    ['machine-chest-press', 'Machine chest press'],
    ['incline-machine-press', 'Incline machine press'],
    ['smith-machine-bench-press', 'Smith machine bench press'],
    ['smith-machine-incline-press', 'Smith machine incline press'],
    ['floor-press', 'Floor press'],
    ['push-up', 'Push-up', 'bw'],
    ['incline-push-up', 'Incline push-up', 'bw'],
    ['decline-push-up', 'Decline push-up', 'bw'],
    ['chest-dip', 'Chest dip', 'bw'],
  ],
  back: [
    ['deadlift', 'Deadlift'],
    ['sumo-deadlift', 'Sumo deadlift'],
    ['rack-pull', 'Rack pull'],
    ['pull-up', 'Pull-up', 'bw'],
    ['chin-up', 'Chin-up', 'bw'],
    ['neutral-grip-pull-up', 'Neutral-grip pull-up', 'bw'],
    ['wide-grip-pull-up', 'Wide-grip pull-up', 'bw'],
    ['muscle-up', 'Muscle-up', 'bw'],
    ['inverted-row', 'Inverted row', 'bw'],
    ['back-extension', 'Back extension', 'bw'],
    ['lat-pulldown', 'Lat pulldown'],
    ['close-grip-lat-pulldown', 'Close-grip lat pulldown'],
    ['single-arm-lat-pulldown', 'Single-arm lat pulldown'],
    ['straight-arm-pulldown', 'Straight-arm pulldown'],
    ['barbell-row', 'Barbell row'],
    ['pendlay-row', 'Pendlay row'],
    ['dumbbell-row', 'Dumbbell row', 'db'],
    ['chest-supported-dumbbell-row', 'Chest-supported dumbbell row', 'db'],
    ['seated-cable-row', 'Seated cable row'],
    ['single-arm-cable-row', 'Single-arm cable row'],
    ['t-bar-row', 'T-bar row'],
    ['machine-row', 'Machine row'],
    ['meadows-row', 'Meadows row'],
    ['seal-row', 'Seal row'],
    ['barbell-shrug', 'Barbell shrug'],
    ['dumbbell-shrug', 'Dumbbell shrug', 'db'],
  ],
  shoulders: [
    ['overhead-press', 'Overhead press'],
    ['push-press', 'Push press'],
    ['dumbbell-shoulder-press', 'Dumbbell shoulder press', 'db'],
    ['arnold-press', 'Arnold press', 'db'],
    ['machine-shoulder-press', 'Machine shoulder press'],
    ['smith-machine-shoulder-press', 'Smith machine shoulder press'],
    ['landmine-press', 'Landmine press'],
    ['lateral-raise', 'Lateral raise', 'db'],
    ['cable-lateral-raise', 'Cable lateral raise'],
    ['machine-lateral-raise', 'Machine lateral raise'],
    ['dumbbell-front-raise', 'Dumbbell front raise', 'db'],
    ['cable-front-raise', 'Cable front raise'],
    ['plate-front-raise', 'Plate front raise'],
    ['rear-delt-fly', 'Rear delt fly', 'db'],
    ['cable-rear-delt-fly', 'Cable rear delt fly'],
    ['reverse-pec-deck', 'Reverse pec deck'],
    ['face-pull', 'Face pull'],
    ['upright-row', 'Upright row'],
    ['pike-push-up', 'Pike push-up', 'bw'],
    ['handstand-push-up', 'Handstand push-up', 'bw'],
  ],
  arms: [
    ['barbell-curl', 'Barbell curl'],
    ['ez-bar-curl', 'EZ-bar curl'],
    ['dumbbell-curl', 'Dumbbell curl', 'db'],
    ['hammer-curl', 'Hammer curl', 'db'],
    ['incline-dumbbell-curl', 'Incline dumbbell curl', 'db'],
    ['concentration-curl', 'Concentration curl', 'db'],
    ['zottman-curl', 'Zottman curl', 'db'],
    ['preacher-curl', 'Preacher curl'],
    ['machine-preacher-curl', 'Machine preacher curl'],
    ['cable-curl', 'Cable curl'],
    ['bayesian-cable-curl', 'Bayesian cable curl'],
    ['rope-hammer-curl', 'Rope hammer curl'],
    ['drag-curl', 'Drag curl'],
    ['reverse-curl', 'Reverse curl'],
    ['wrist-curl', 'Wrist curl'],
    ['triceps-pushdown', 'Triceps pushdown'],
    ['rope-pushdown', 'Rope pushdown'],
    ['overhead-cable-triceps-extension', 'Overhead cable triceps extension'],
    ['dumbbell-overhead-triceps-extension', 'Dumbbell overhead triceps extension'],
    ['skull-crusher', 'Skull crusher'],
    ['close-grip-bench-press', 'Close-grip bench press'],
    ['jm-press', 'JM press'],
    ['machine-triceps-extension', 'Machine triceps extension'],
    ['dumbbell-kickback', 'Dumbbell kickback', 'db'],
    ['triceps-dip', 'Triceps dip', 'bw'],
    ['bench-dip', 'Bench dip', 'bw'],
    ['diamond-push-up', 'Diamond push-up', 'bw'],
  ],
  legs: [
    ['back-squat', 'Back squat'],
    ['front-squat', 'Front squat'],
    ['box-squat', 'Box squat'],
    ['goblet-squat', 'Goblet squat'],
    ['hack-squat', 'Hack squat'],
    ['belt-squat', 'Belt squat'],
    ['smith-machine-squat', 'Smith machine squat'],
    ['leg-press', 'Leg press'],
    ['bulgarian-split-squat', 'Bulgarian split squat', 'db'],
    ['dumbbell-lunge', 'Dumbbell lunge', 'db'],
    ['dumbbell-walking-lunge', 'Dumbbell walking lunge', 'db'],
    ['barbell-lunge', 'Barbell lunge'],
    ['dumbbell-step-up', 'Dumbbell step-up', 'db'],
    ['romanian-deadlift', 'Romanian deadlift'],
    ['dumbbell-romanian-deadlift', 'Dumbbell Romanian deadlift', 'db'],
    ['stiff-leg-deadlift', 'Stiff-leg deadlift'],
    ['trap-bar-deadlift', 'Trap bar deadlift'],
    ['good-morning', 'Good morning'],
    ['hip-thrust', 'Hip thrust'],
    ['glute-bridge', 'Glute bridge', 'bw'],
    ['cable-glute-kickback', 'Cable glute kickback'],
    ['hip-abduction', 'Hip abduction'],
    ['hip-adduction', 'Hip adduction'],
    ['leg-extension', 'Leg extension'],
    ['lying-leg-curl', 'Lying leg curl'],
    ['seated-leg-curl', 'Seated leg curl'],
    ['nordic-curl', 'Nordic curl', 'bw'],
    ['standing-calf-raise', 'Standing calf raise'],
    ['seated-calf-raise', 'Seated calf raise'],
    ['leg-press-calf-raise', 'Leg press calf raise'],
    ['bodyweight-squat', 'Bodyweight squat', 'bw'],
    ['pistol-squat', 'Pistol squat', 'bw'],
    ['cossack-squat', 'Cossack squat', 'bw'],
  ],
  core: [
    ['plank', 'Plank', 'bw'],
    ['side-plank', 'Side plank', 'bw'],
    ['hollow-hold', 'Hollow hold', 'bw'],
    ['hanging-leg-raise', 'Hanging leg raise', 'bw'],
    ['hanging-knee-raise', 'Hanging knee raise', 'bw'],
    ['lying-leg-raise', 'Lying leg raise', 'bw'],
    ['crunch', 'Crunch', 'bw'],
    ['sit-up', 'Sit-up', 'bw'],
    ['decline-sit-up', 'Decline sit-up', 'bw'],
    ['v-up', 'V-up', 'bw'],
    ['ab-wheel-rollout', 'Ab wheel rollout', 'bw'],
    ['russian-twist', 'Russian twist', 'bw'],
    ['dead-bug', 'Dead bug', 'bw'],
    ['mountain-climber', 'Mountain climber', 'bw'],
    ['dragon-flag', 'Dragon flag', 'bw'],
    ['cable-crunch', 'Cable crunch'],
    ['machine-crunch', 'Machine crunch'],
    ['pallof-press', 'Pallof press'],
    ['cable-woodchop', 'Cable woodchop'],
    ['farmers-walk', "Farmer's walk", 'db'],
  ],
};

export const CATALOG: CatalogExercise[] = MUSCLES.flatMap((muscle) =>
  BY_MUSCLE[muscle].map(([key, name, k = 'w']) => ({
    key,
    name,
    kind: k === 'bw' ? 'bodyweight' : 'weights',
    perDumbbell: k === 'db',
    muscle,
  })),
);

const byKey = new Map(CATALOG.map((e) => [e.key, e]));

/** The catalogue entry for `key`, or undefined. */
export function catalogExercise(key: string): CatalogExercise | undefined {
  return byKey.get(key);
}
