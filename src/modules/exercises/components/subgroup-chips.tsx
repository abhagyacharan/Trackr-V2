'use client';

import { Toggle } from '@/components/ui/toggle';
import type { Muscle } from '../catalog';
import { MUSCLE_LABEL, type SubgroupFilter, type SubgroupGroup } from './exercise-list';

/** The outlined chip of the subgroup rows (1d, 4c, 1e): a hairline ring, filled when pressed. */
export const CHIP_OUT =
  'bg-transparent text-muted shadow-[inset_0_0_0_1.5px_var(--hairline)] data-on:bg-ink data-on:text-background data-on:shadow-none';

/**
 * 1d / 4c: the second chip row under the muscle chips. All, each subgroup that has entries and
 * Other only if it has some (the `groups` come from `groupBySubgroup`). One chip is pressed.
 * Enter on a chip toggles it; it must not reach cmdk, which would pick a row.
 */
export function SubgroupChips({
  muscle,
  groups,
  value,
  onChange,
}: {
  muscle: Muscle;
  groups: readonly Pick<SubgroupGroup<unknown>, 'subgroup' | 'label'>[];
  value: SubgroupFilter;
  onChange: (value: SubgroupFilter) => void;
}) {
  const chip = (key: string, label: string, on: boolean, next: SubgroupFilter) => (
    <Toggle
      key={key}
      variant="chip"
      pressed={on}
      onPressedChange={() => onChange(next)}
      className={`min-w-tap ${CHIP_OUT}`}
    >
      {label}
    </Toggle>
  );
  return (
    <div
      role="group"
      aria-label={`${MUSCLE_LABEL[muscle]} subgroup`}
      className="mt-2 flex flex-wrap gap-2"
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.stopPropagation();
      }}
    >
      {chip('all', 'All', value === null, null)}
      {groups.map((g) => chip(g.subgroup, g.label, value === g.subgroup, g.subgroup))}
    </div>
  );
}
