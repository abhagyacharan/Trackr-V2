// 1d Log an exercise: the list it picks from (flows/01-today-log.md, screen 1d). Pure.
// The built-in catalogue merged with the user's own exercises: a user row hides the catalogue
// row of the same name (name key); archived user rows are hidden (picking the catalogue row
// then brings the user's exercise back, decisions 2026-12-14). It never guesses an exercise.
import { formatDay } from '@/modules/today/format-date';
import type { ExerciseDto, SetDto } from '@/modules/today/types';
import {
  CATALOG,
  SUBGROUPS,
  SUBGROUP_LABEL,
  nameKey,
  type CatalogExercise,
  type ExerciseKind,
  type Muscle,
  type Subgroup,
} from '../catalog';

export type PickEntry = {
  /** Unique within the list: `u:<exercise id>` or `c:<catalogue key>`. */
  key: string;
  /** The user's exercise; null for a catalogue row not adopted yet. */
  exerciseId: string | null;
  catalogKey: string | null;
  name: string;
  kind: ExerciseKind;
  perDumbbell: boolean;
  muscle: Muscle | null;
  /** The finer group inside the muscle; null is Other. */
  subgroup: Subgroup | null;
  /** The latest earlier date it was logged (null: never, or catalogue). */
  lastDate: string | null;
  /** Sets on the date shown. */
  todayCount: number;
  /** When it was last logged on the date shown (ISO), for Recent. */
  todayAt: string | null;
};

export const MUSCLE_LABEL: Record<Muscle, string> = {
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulders',
  arms: 'Arms',
  legs: 'Legs',
  core: 'Core',
};

const collator = new Intl.Collator('en-GB', { sensitivity: 'base', numeric: true });
const byName = (a: PickEntry, b: PickEntry) => collator.compare(a.name, b.name);

/** The user's exercises and the catalogue as one list, A–Z. */
export function mergeExercises(
  exercises: readonly ExerciseDto[],
  todaySets: readonly SetDto[],
  catalog: readonly CatalogExercise[] = CATALOG,
): PickEntry[] {
  const count = new Map<string, number>();
  const at = new Map<string, string>();
  for (const s of todaySets) {
    count.set(s.exerciseId, (count.get(s.exerciseId) ?? 0) + 1);
    const prev = at.get(s.exerciseId);
    if (!prev || s.loggedAt > prev) at.set(s.exerciseId, s.loggedAt);
  }
  const out: PickEntry[] = [];
  const taken = new Set<string>();
  for (const e of exercises) {
    if (e.archived) continue;
    taken.add(nameKey(e.name));
    out.push({
      key: `u:${e.id}`,
      exerciseId: e.id,
      catalogKey: e.catalogKey,
      name: e.name,
      kind: e.kind,
      perDumbbell: e.perDumbbell,
      muscle: e.muscle,
      subgroup: e.subgroup,
      lastDate: e.lastSession?.date ?? null,
      todayCount: count.get(e.id) ?? 0,
      todayAt: at.get(e.id) ?? null,
    });
  }
  for (const c of catalog) {
    if (taken.has(nameKey(c.name))) continue;
    out.push({
      key: `c:${c.key}`,
      exerciseId: null,
      catalogKey: c.key,
      name: c.name,
      kind: c.kind,
      perDumbbell: c.perDumbbell,
      muscle: c.muscle,
      subgroup: c.subgroup,
      lastDate: null,
      todayCount: 0,
      todayAt: null,
    });
  }
  return out.sort(byName);
}

/**
 * Recent: the last `n` exercises logged that are not in today's day, newest first (today's
 * by the time logged, then earlier ones by their last date).
 */
export function recentEntries(
  entries: readonly PickEntry[],
  dayExerciseIds: ReadonlySet<string>,
  n = 5,
): PickEntry[] {
  return entries
    .filter(
      (e) =>
        e.exerciseId !== null &&
        !dayExerciseIds.has(e.exerciseId) &&
        (e.todayCount > 0 || e.lastDate !== null),
    )
    .sort((a, b) => {
      if (a.todayAt || b.todayAt) {
        if (!a.todayAt) return 1;
        if (!b.todayAt) return -1;
        return a.todayAt < b.todayAt ? 1 : a.todayAt > b.todayAt ? -1 : 0;
      }
      return a.lastDate! < b.lastDate! ? 1 : a.lastDate! > b.lastDate! ? -1 : byName(a, b);
    })
    .slice(0, n);
}

const fold = (s: string) =>
  s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** A subgroup chip's value: a subgroup, `'other'` (no subgroup) or null (All). */
export type SubgroupFilter = Subgroup | 'other' | null;

/**
 * The entries matching a muscle chip (null: All), a subgroup chip (null: All; only with a
 * muscle) and a search (anywhere in the name).
 */
export function filterEntries(
  entries: readonly PickEntry[],
  {
    muscle,
    subgroup = null,
    query,
  }: { muscle: Muscle | null; subgroup?: SubgroupFilter; query: string },
): PickEntry[] {
  const q = fold(query);
  return entries.filter(
    (e) =>
      (muscle === null || e.muscle === muscle) &&
      (muscle === null ||
        subgroup === null ||
        (subgroup === 'other' ? e.subgroup === null : e.subgroup === subgroup)) &&
      (q === '' || fold(e.name).includes(q)),
  );
}

export type SubgroupGroup<T = PickEntry> = {
  /** The subgroup, or `'other'` for entries without one. */
  subgroup: Subgroup | 'other';
  label: string;
  entries: T[];
};

/**
 * One muscle's entries grouped by subgroup, in SUBGROUPS order with Other last; a group with
 * no entries is left out. The entries keep their order (A–Z).
 */
export function groupBySubgroup<T extends { muscle: Muscle | null; subgroup: Subgroup | null }>(
  muscle: Muscle,
  entries: readonly T[],
): SubgroupGroup<T>[] {
  const own = entries.filter((e) => e.muscle === muscle);
  const out: SubgroupGroup<T>[] = SUBGROUPS[muscle].map((g) => ({
    subgroup: g,
    label: SUBGROUP_LABEL[g],
    entries: own.filter((e) => e.subgroup === g),
  }));
  out.push({ subgroup: 'other', label: 'Other', entries: own.filter((e) => e.subgroup === null) });
  return out.filter((g) => g.entries.length > 0);
}

/** A group's heading in the subgroup chip's own list: "Upper chest", "Lats", "Other". */
export function subgroupHeading(muscle: Muscle, group: Subgroup | 'other'): string {
  if (group === 'other') return 'Other';
  const label = SUBGROUP_LABEL[group];
  return muscle === 'chest' ? `${label} ${MUSCLE_LABEL[muscle].toLowerCase()}` : label;
}

/** True when the search is exactly the name of an entry (then no Create row). */
export function hasExactName(entries: readonly PickEntry[], query: string): boolean {
  const k = nameKey(query);
  return k !== '' && entries.some((e) => nameKey(e.name) === k);
}

/**
 * The row's sub line: "Chest · upper · bodyweight · last Mon 30 Nov" or "Arms · today, 4
 * sets". A catalogue exercise with no subgroup (Other) says "several muscles".
 */
export function entrySub(entry: PickEntry, today?: string): string {
  const parts: string[] = [];
  if (entry.muscle) {
    parts.push(MUSCLE_LABEL[entry.muscle]);
    if (entry.subgroup) parts.push(SUBGROUP_LABEL[entry.subgroup].toLowerCase());
    else if (entry.catalogKey !== null) parts.push('several muscles');
  }
  if (entry.kind === 'bodyweight') parts.push('bodyweight');
  if (entry.todayCount > 0) {
    parts.push(`today, ${entry.todayCount} ${entry.todayCount === 1 ? 'set' : 'sets'}`);
  } else if (entry.lastDate) {
    parts.push(`last ${formatDay(entry.lastDate, 'short', today)}`);
  }
  if (parts.length === 0) parts.push('Weights');
  return parts.join(' · ');
}
