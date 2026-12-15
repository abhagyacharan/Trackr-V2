'use client';

import * as React from 'react';
import { RadioGroup as RadioGroupPrimitive } from 'radix-ui';
import { cn } from '@/lib/cn';
import { FOCUS } from './styles';

// shadcn/ui radio-group (Radix), restyled to the prototypes' .choices/.radio. Use RadioGroupItem
// alone (a 24 px ring) or RadioChoice: the whole card is the radio (0h units, 0j split).

function RadioGroup({
  className,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Root>) {
  return (
    <RadioGroupPrimitive.Root
      data-slot="radio-group"
      className={cn('grid w-full gap-2', className)}
      {...props}
    />
  );
}

const RING =
  'grid size-6 shrink-0 place-items-center rounded-full shadow-[inset_0_0_0_2px_var(--muted)] group-data-checked/choice:shadow-[inset_0_0_0_2px_var(--ink)]';

function RadioGroupItem({
  className,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Item>) {
  return (
    <RadioGroupPrimitive.Item
      data-slot="radio-group-item"
      className={cn(
        'group/choice relative grid size-6 shrink-0 place-items-center rounded-full',
        'after:absolute after:-inset-[10px]',
        'disabled:cursor-not-allowed disabled:opacity-45',
        FOCUS,
        className,
      )}
      {...props}
    >
      <span aria-hidden="true" className={RING}>
        <RadioGroupPrimitive.Indicator className="size-3 rounded-full bg-ink" />
      </span>
    </RadioGroupPrimitive.Item>
  );
}

/** A choice card: the whole card is one radio; children are its name, sub line and tag. */
function RadioChoice({
  className,
  children,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Item>) {
  return (
    <RadioGroupPrimitive.Item
      data-slot="radio-choice"
      className={cn(
        'group/choice flex min-h-dock w-full items-center gap-3 rounded-md bg-surface px-4 py-3 text-left text-ink',
        'disabled:cursor-not-allowed disabled:opacity-45 data-checked:shadow-[inset_0_0_0_2px_var(--ink)]',
        FOCUS,
        className,
      )}
      {...props}
    >
      <span aria-hidden="true" className={RING}>
        <RadioGroupPrimitive.Indicator className="size-3 rounded-full bg-ink" />
      </span>
      <span className="min-w-0 flex-1">{children}</span>
    </RadioGroupPrimitive.Item>
  );
}

export { RadioGroup, RadioGroupItem, RadioChoice };
