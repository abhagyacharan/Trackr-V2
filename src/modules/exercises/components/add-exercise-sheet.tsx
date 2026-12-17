'use client';

import * as React from 'react';
import { Plus, X } from '@/components/icons';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Empty, EmptyContent, EmptyDescription, EmptyTitle } from '@/components/ui/empty';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { FadeIn, SkeletonMark } from '@/components/ui/fade-in';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useIsDesktop } from '@/components/use-media-query';
import { haptic } from '@/lib/haptics';
import { SheetHeader } from '@/modules/today/components/sheet-header';
import { shownDay } from '@/modules/today/summary';
import type { TodayBootstrap } from '@/modules/today/types';
import { MUSCLES, type Muscle, type Subgroup } from '../catalog';
import {
  MUSCLE_LABEL,
  entrySub,
  filterEntries,
  groupBySubgroup,
  hasExactName,
  mergeExercises,
  recentEntries,
  subgroupHeading,
  type PickEntry,
  type SubgroupFilter,
} from './exercise-list';
import { MuscleIcon } from './muscle-icon';
import { SubgroupChips } from './subgroup-chips';

// The prototype's .group-h (small muted label), over the kit's display-caps group heading.
const GROUP_H =
  '[&_[cmdk-group-heading]]:mx-1 [&_[cmdk-group-heading]]:mt-6 [&_[cmdk-group-heading]]:mb-2 [&_[cmdk-group-heading]]:font-body [&_[cmdk-group-heading]]:text-sm [&_[cmdk-group-heading]]:leading-[var(--leading-sm)] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:tracking-normal [&_[cmdk-group-heading]]:text-muted [&_[cmdk-group-heading]]:normal-case';
const FIRST_GROUP = '[&_[cmdk-group-heading]]:mt-3';
// cmdk highlights the first row for the keyboard; on the phone a row only lights when touched
const ITEM = 'max-lg:data-selected:bg-surface max-lg:active:bg-well';

/**
 * 1d Log an exercise: Today · <day>, Recent (the last 5 logged not in today's day) and All
 * exercises A–Z, over the built-in catalogue merged with the user's own; muscle chips and a
 * search (cmdk: arrows and Enter on desktop). No exact match offers Create "<name>" (1e).
 * Phone: a full-height sheet, search not focused; desktop: a dialog with the search focused.
 */
export function AddExerciseSheet({
  open,
  onOpenChange,
  data,
  loading,
  today,
  onPick,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: TodayBootstrap | null;
  /** Today's data is still on its way (shows the skeleton instead of the lists). */
  loading: boolean;
  today: string;
  onPick: (entry: PickEntry) => void;
  onCreate: (name: string, muscle: Muscle | null, subgroup: Subgroup | null) => void;
}) {
  const desktop = useIsDesktop();
  const [query, setQuery] = React.useState('');
  const [muscle, setMuscle] = React.useState<Muscle | null>(null);
  // The second chip row: null is All. It resets whenever the muscle changes.
  const [subgroup, setSubgroup] = React.useState<SubgroupFilter>(null);

  const entries = React.useMemo(
    () => mergeExercises(data?.exercises ?? [], data?.todaySets ?? []),
    [data],
  );

  const shown = data ? shownDay(data) : null;
  const trainingDay = shown && !shown.day.isRest ? shown.day : null;

  const item = (e: PickEntry) => (
    <CommandItem
      key={e.key}
      value={e.key}
      onSelect={() => {
        haptic('select');
        onPick(e);
      }}
      className={ITEM}
    >
      <span className="grid size-[36px] shrink-0 place-items-center rounded-sm bg-well text-muted">
        <MuscleIcon muscle={e.muscle} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block leading-[1.25] font-bold [overflow-wrap:anywhere]">{e.name}</span>
        <span className="mt-[2px] block text-sm text-muted">{entrySub(e, today)}</span>
      </span>
    </CommandItem>
  );

  const q = query.trim();
  // The subgroups of the chosen muscle that have entries (the chip row and the headings).
  const groups = React.useMemo(
    () => (muscle ? groupBySubgroup(muscle, entries) : []),
    [muscle, entries],
  );
  // A chip whose group went empty (the data changed under it) falls back to All.
  const activeSub: SubgroupFilter =
    subgroup !== null && groups.some((g) => g.subgroup === subgroup) ? subgroup : null;
  // Create from a search keeps the subgroup chip that is on (hidden while searching).
  const createSub: Subgroup | null = activeSub && activeSub !== 'other' ? activeSub : null;
  const showSkeleton = loading && !data;
  let body: React.ReactNode;
  if (showSkeleton) {
    body = (
      <div className="mt-3" aria-busy="true" aria-label="Loading your exercises">
        <SkeletonMark />
        <Skeleton className="mx-1 mb-2 h-4 w-[110px]" />
        <div className="grid gap-[2px] overflow-hidden rounded-md bg-background">
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="flex min-h-row items-center gap-3 bg-surface px-[14px]">
              <Skeleton className="size-[36px]" />
              <div>
                <Skeleton className="h-[14px]" style={{ width: 140 + (i % 3) * 30 }} />
                <Skeleton className="mt-2 h-[11px] w-[110px]" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  } else if (q) {
    const found = filterEntries(entries, { muscle, subgroup: null, query: q });
    body = found.length ? (
      <CommandGroup
        heading={`${found.length} ${found.length === 1 ? 'match' : 'matches'}`}
        className={`${GROUP_H} ${FIRST_GROUP}`}
      >
        {found.map(item)}
        {hasExactName(entries, q) ? null : (
          <CommandItem
            value="create"
            onSelect={() => onCreate(q, muscle, createSub)}
            className={ITEM}
          >
            <span className="grid size-[36px] shrink-0 place-items-center rounded-sm bg-accent text-on-accent">
              <Plus />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block leading-[1.25] font-bold [overflow-wrap:anywhere]">
                Create &ldquo;{q}&rdquo;
              </span>
              <span className="mt-[2px] block text-sm text-muted">New exercise</span>
            </span>
          </CommandItem>
        )}
      </CommandGroup>
    ) : (
      <Empty className="mt-3">
        <EmptyTitle>No exercise called &ldquo;{q}&rdquo;</EmptyTitle>
        <EmptyDescription>Create it once and it&apos;s in your list from now on.</EmptyDescription>
        <EmptyContent>
          <Button size="sm" onClick={() => onCreate(q, muscle, createSub)}>
            <Plus />
            Create &ldquo;{q}&rdquo;
          </Button>
        </EmptyContent>
      </Empty>
    );
  } else if (muscle) {
    // All: the muscle under its subgroup headings; a subgroup chip: just that list
    const shownGroups =
      activeSub === null ? groups : groups.filter((g) => g.subgroup === activeSub);
    body = (
      <>
        {shownGroups.map((g, i) => (
          <CommandGroup
            key={g.subgroup}
            heading={`${
              activeSub === null ? g.label : subgroupHeading(muscle, g.subgroup)
            } · ${g.entries.length}`}
            className={i === 0 ? `${GROUP_H} ${FIRST_GROUP}` : GROUP_H}
          >
            {g.entries.map(item)}
          </CommandGroup>
        ))}
      </>
    );
  } else {
    const byId = new Map(entries.filter((e) => e.exerciseId).map((e) => [e.exerciseId!, e]));
    const dayEntries = (trainingDay?.exerciseIds ?? [])
      .map((id) => byId.get(id))
      .filter((e): e is PickEntry => !!e);
    const dayIds = new Set(dayEntries.map((e) => e.exerciseId!));
    const recent = recentEntries(entries, dayIds);
    const above = new Set([...dayEntries, ...recent].map((e) => e.key));
    const rest = entries.filter((e) => !above.has(e.key));
    body = (
      <>
        {trainingDay && dayEntries.length ? (
          <CommandGroup
            heading={`Today · ${trainingDay.name}`}
            className={`${GROUP_H} ${FIRST_GROUP}`}
          >
            {dayEntries.map(item)}
          </CommandGroup>
        ) : null}
        {recent.length ? (
          <CommandGroup
            heading="Recent"
            className={dayEntries.length ? GROUP_H : `${GROUP_H} ${FIRST_GROUP}`}
          >
            {recent.map(item)}
          </CommandGroup>
        ) : null}
        <CommandGroup
          heading="All exercises"
          className={dayEntries.length || recent.length ? GROUP_H : `${GROUP_H} ${FIRST_GROUP}`}
        >
          {rest.map(item)}
        </CommandGroup>
      </>
    );
  }

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Log an exercise"
      variant="full"
      className="lg:w-[640px]"
    >
      <div className="flex h-full min-h-0 flex-col">
        <SheetHeader title="Log an exercise" action="Cancel" onAction={() => onOpenChange(false)} />
        <Command
          label="Search exercises"
          shouldFilter={false}
          loop
          className="mt-[14px] min-h-0 flex-1 gap-0"
        >
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder="Search exercises"
            autoFocus={desktop === true}
            end={
              query ? (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Clear search"
                  onClick={() => setQuery('')}
                >
                  <X />
                </Button>
              ) : null
            }
          />
          {/* Enter on a chip toggles it; it must not reach cmdk, which would pick a row */}
          <div
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.stopPropagation();
            }}
          >
            <ToggleGroup
              type="single"
              variant="chip"
              aria-label="Muscle group"
              value={muscle ?? 'all'}
              onValueChange={(v: string) => {
                setMuscle(v && v !== 'all' ? (v as Muscle) : null);
                setSubgroup(null);
              }}
              className="mt-3"
            >
              <ToggleGroupItem value="all" className="min-w-tap justify-center">
                All
              </ToggleGroupItem>
              {MUSCLES.map((m) => (
                <ToggleGroupItem key={m} value={m} className="min-w-tap justify-center">
                  <MuscleIcon muscle={m} size={16} className="-ml-[2px]" />
                  {MUSCLE_LABEL[m]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          {muscle && !q && !showSkeleton && groups.length > 0 ? (
            <SubgroupChips
              muscle={muscle}
              groups={groups}
              value={activeSub}
              onChange={setSubgroup}
            />
          ) : null}
          <CommandList
            aria-label="Exercises"
            className="mt-[6px] max-h-none min-h-0 flex-1 lg:max-h-[440px] lg:flex-none"
          >
            {showSkeleton ? body : <FadeIn>{body}</FadeIn>}
          </CommandList>
        </Command>
        {desktop ? (
          <p className="mt-3 text-center text-xs text-muted">
            ↑ ↓ to move · Enter to pick · Esc closes
          </p>
        ) : null}
      </div>
    </ResponsiveSheet>
  );
}
