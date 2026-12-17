'use client';

import * as React from 'react';
import { Plus } from '@/components/icons';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { FieldError } from '@/components/ui/field';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  CATALOG,
  MUSCLES,
  SUBGROUP_LABEL,
  nameKey,
  type Muscle,
  type Subgroup,
} from '@/modules/exercises/catalog';
import {
  groupBySubgroup,
  subgroupHeading,
  type SubgroupFilter,
} from '@/modules/exercises/components/exercise-list';
import { SubgroupChips } from '@/modules/exercises/components/subgroup-chips';
import { haptic } from '@/lib/haptics';
import { createExercise } from '@/modules/exercises/actions';
import type { SplitEditorExerciseDto } from '@/modules/split/types';
import type { AddExerciseInput } from './use-split-editor';
import { cap, MuscleIcon } from './muscle-icon';

type Row = {
  /** Unique, for cmdk. */
  value: string;
  name: string;
  muscle: Muscle | null;
  subgroup: Subgroup | null;
  /** From the built-in catalogue (an Other one is "several muscles"). */
  catalogue: boolean;
  kind: 'weights' | 'bodyweight';
  perDumbbell: boolean;
  input: AddExerciseInput;
};

const LEAD =
  'grid size-[36px] shrink-0 place-items-center rounded-sm bg-well text-muted group-data-selected/command-item:bg-surface';

/** "Chest · upper · weights", "Chest · several muscles · bodyweight". */
function rowSub(r: Row): string {
  const type = r.kind === 'bodyweight' ? 'bodyweight' : r.perDumbbell ? 'per dumbbell' : 'weights';
  if (!r.muscle) return `No muscle group · ${type}`;
  const mid = r.subgroup
    ? SUBGROUP_LABEL[r.subgroup].toLowerCase()
    : r.catalogue
      ? 'several muscles'
      : null;
  return [cap(r.muscle), mid, type].filter(Boolean).join(' · ');
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dayName: string;
  /** The exercises already in the day. */
  inDay: readonly SplitEditorExerciseDto[];
  /** The user's own exercises that the picker can offer (not from the catalogue). */
  custom: readonly SplitEditorExerciseDto[];
  onAdd: (input: AddExerciseInput) => void;
};

/**
 * "Add to <day>" (1d from 4c and 0k): the built-in catalogue plus all the user's own exercises
 * (`SplitEditorDto.custom`), muscle chips and search. Exercises already in the day are left
 * out. A name that is not in the list can be created (weights, any muscle) and added.
 */
export function AddExerciseSheet({ open, onOpenChange, dayName, ...rest }: Props) {
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      variant="full"
      title={`Add to ${dayName}`}
      showTitle
    >
      <AddExerciseBody onOpenChange={onOpenChange} {...rest} />
    </ResponsiveSheet>
  );
}

// The sheet's content is mounted only while it is open, so each opening starts clean.
function AddExerciseBody({
  onOpenChange,
  inDay,
  custom,
  onAdd,
}: Pick<Props, 'onOpenChange' | 'inDay' | 'custom' | 'onAdd'>) {
  const [query, setQuery] = React.useState('');
  const [chip, setChip] = React.useState<Muscle | 'all'>('all');
  const [subgroup, setSubgroup] = React.useState<SubgroupFilter>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const rows = React.useMemo(() => {
    const taken = new Set(inDay.map((e) => nameKey(e.name)));
    const mine: Row[] = custom
      .filter((e) => !taken.has(nameKey(e.name)))
      .map((e) => ({
        value: `mine:${e.id}`,
        name: e.name,
        muscle: e.muscle,
        subgroup: e.subgroup,
        catalogue: e.catalogKey !== null,
        kind: e.kind,
        perDumbbell: e.perDumbbell,
        input: { exerciseId: e.id },
      }));
    const mineKeys = new Set(mine.map((r) => nameKey(r.name)));
    const catalogue: Row[] = CATALOG.filter(
      (e) => !taken.has(nameKey(e.name)) && !mineKeys.has(nameKey(e.name)),
    ).map((e) => ({
      value: `cat:${e.key}`,
      name: e.name,
      muscle: e.muscle,
      subgroup: e.subgroup,
      catalogue: true,
      kind: e.kind,
      perDumbbell: e.perDumbbell,
      input: { catalogKey: e.key },
    }));
    return [...mine, ...catalogue].sort((a, b) => a.name.localeCompare(b.name, 'en-GB'));
  }, [inDay, custom]);

  const q = query.trim();
  const muscleRows = React.useMemo(
    () => (chip === 'all' ? rows : rows.filter((r) => r.muscle === chip)),
    [rows, chip],
  );
  const groups = React.useMemo(
    () => (chip === 'all' ? [] : groupBySubgroup(chip, muscleRows)),
    [chip, muscleRows],
  );
  const activeSub: SubgroupFilter =
    subgroup !== null && groups.some((g) => g.subgroup === subgroup) ? subgroup : null;
  // A search hides the subgroup row and looks through the whole muscle.
  const grouped = chip !== 'all' && q === '';
  const shownGroups = activeSub === null ? groups : groups.filter((g) => g.subgroup === activeSub);
  const createSub: Subgroup | null = activeSub && activeSub !== 'other' ? activeSub : null;
  const exact = q !== '' && [...rows, ...inDay].some((r) => nameKey(r.name) === nameKey(q));

  function pick(row: Row) {
    haptic('select');
    onAdd(row.input);
    onOpenChange(false);
  }

  const item = (r: Row) => (
    <CommandItem key={r.value} value={r.name} onSelect={() => pick(r)}>
      <span className={LEAD}>
        <MuscleIcon muscle={r.muscle} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold [overflow-wrap:anywhere]">{r.name}</span>
        <span className="block text-sm text-muted">{rowSub(r)}</span>
      </span>
    </CommandItem>
  );

  async function create() {
    if (busy || q === '') return;
    setBusy(true);
    setError(null);
    try {
      const res = await createExercise({
        name: q,
        kind: 'weights',
        perDumbbell: false,
        muscle: chip === 'all' ? null : chip,
        subgroup: createSub,
      });
      if (!res.ok) {
        setError(
          res.error === 'name_taken'
            ? `You already have an exercise called "${q}".`
            : res.error === 'invalid'
              ? 'Check the name: 1 to 60 characters.'
              : res.error,
        );
        setBusy(false);
        return;
      }
      onAdd({ exerciseId: res.data.id });
      onOpenChange(false);
    } catch {
      setError("Couldn't create it. Check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <Command
      shouldFilter
      filter={(value, search) =>
        value.toLowerCase().includes(search.trim().toLowerCase()) ? 1 : 0
      }
      className="min-h-0 flex-1"
    >
      <CommandInput
        placeholder="Search exercises"
        value={query}
        onValueChange={setQuery}
        aria-label="Search exercises"
      />
      <ToggleGroup
        type="single"
        variant="chip"
        aria-label="Muscle group"
        value={chip}
        onValueChange={(v) => {
          setChip((v || 'all') as Muscle | 'all');
          setSubgroup(null);
        }}
        className="mt-1"
      >
        <ToggleGroupItem value="all">All</ToggleGroupItem>
        {MUSCLES.map((m) => (
          <ToggleGroupItem key={m} value={m}>
            <MuscleIcon muscle={m} size={16} />
            {cap(m)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {grouped && groups.length > 0 ? (
        <SubgroupChips
          muscle={chip as Muscle}
          groups={groups}
          value={activeSub}
          onChange={setSubgroup}
        />
      ) : null}
      {error ? <FieldError className="mt-2">{error}</FieldError> : null}
      <CommandList className="mt-1 max-h-none flex-1 lg:max-h-[440px]">
        <CommandEmpty>{q ? `No exercise called “${q}”.` : 'Nothing here.'}</CommandEmpty>
        {grouped ? (
          shownGroups.map((g, i) => (
            <CommandGroup
              key={g.subgroup}
              heading={`${
                activeSub === null ? g.label : subgroupHeading(chip as Muscle, g.subgroup)
              } · ${g.entries.length}`}
              className={i > 0 ? 'mt-2' : undefined}
            >
              {g.entries.map(item)}
            </CommandGroup>
          ))
        ) : (
          <CommandGroup
            heading={
              chip === 'all'
                ? 'All exercises'
                : `${cap(chip)} · ${muscleRows.length} ${muscleRows.length === 1 ? 'exercise' : 'exercises'}`
            }
          >
            {muscleRows.map(item)}
          </CommandGroup>
        )}
        <CommandGroup forceMount className="mt-2">
          {q !== '' && !exact ? (
            <CommandItem
              value={`create ${q}`}
              forceMount
              disabled={busy}
              onSelect={() => void create()}
            >
              <span className="grid size-[36px] shrink-0 place-items-center rounded-sm bg-accent text-on-accent">
                <Plus />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold [overflow-wrap:anywhere]">
                  Create &ldquo;{q}&rdquo;
                </span>
                <span className="block text-sm text-muted">
                  {busy ? 'Creating…' : 'New exercise'}
                </span>
              </span>
            </CommandItem>
          ) : null}
        </CommandGroup>
      </CommandList>
    </Command>
  );
}
