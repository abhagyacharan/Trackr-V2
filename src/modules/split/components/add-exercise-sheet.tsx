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
import { CATALOG, MUSCLES, nameKey, type Muscle } from '@/modules/exercises/catalog';
import { createExercise } from '@/modules/exercises/actions';
import type { SplitEditorExerciseDto } from '@/modules/split/types';
import type { AddExerciseInput } from './use-split-editor';
import { cap, exerciseSub, MuscleIcon } from './muscle-icon';

type Row = {
  /** Unique, for cmdk. */
  value: string;
  name: string;
  muscle: Muscle | null;
  kind: 'weights' | 'bodyweight';
  perDumbbell: boolean;
  input: AddExerciseInput;
};

const LEAD =
  'grid size-[36px] shrink-0 place-items-center rounded-sm bg-well text-muted group-data-selected/command-item:bg-surface';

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
 * "Add to <day>" (1d from 4c and 0k): the built-in catalogue plus the user's own exercises that
 * are already in their split, muscle chips and search. Exercises already in the day are left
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
      kind: e.kind,
      perDumbbell: e.perDumbbell,
      input: { catalogKey: e.key },
    }));
    return [...mine, ...catalogue].sort((a, b) => a.name.localeCompare(b.name, 'en-GB'));
  }, [inDay, custom]);

  const shown = chip === 'all' ? rows : rows.filter((r) => r.muscle === chip);
  const q = query.trim();
  const exact = q !== '' && [...rows, ...inDay].some((r) => nameKey(r.name) === nameKey(q));

  function pick(row: Row) {
    onAdd(row.input);
    onOpenChange(false);
  }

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
        onValueChange={(v) => setChip((v || 'all') as Muscle | 'all')}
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
      {error ? <FieldError className="mt-2">{error}</FieldError> : null}
      <CommandList className="mt-1 max-h-none flex-1 lg:max-h-[440px]">
        <CommandEmpty>{q ? `No exercise called “${q}”.` : 'Nothing here.'}</CommandEmpty>
        <CommandGroup
          heading={
            chip === 'all'
              ? 'All exercises'
              : `${cap(chip)} · ${shown.length} ${shown.length === 1 ? 'exercise' : 'exercises'}`
          }
        >
          {shown.map((r) => (
            <CommandItem key={r.value} value={r.name} onSelect={() => pick(r)}>
              <span className={LEAD}>
                <MuscleIcon muscle={r.muscle} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold [overflow-wrap:anywhere]">{r.name}</span>
                <span className="block text-sm text-muted">{exerciseSub(r)}</span>
              </span>
            </CommandItem>
          ))}
        </CommandGroup>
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
