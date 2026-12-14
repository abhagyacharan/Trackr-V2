'use client';

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Toggle as TogglePrimitive } from 'radix-ui';
import { cn } from '@/lib/cn';
import { FOCUS } from './styles';

// shadcn/ui toggle (Radix), restyled. The variants are the prototypes' pressable shapes:
// a segment of .seg, a .chip (muscle filter), a .numpick cell (days a week).
const toggleVariants = cva(
  [
    'relative inline-flex items-center justify-center gap-[6px] whitespace-nowrap select-none',
    'disabled:cursor-not-allowed disabled:opacity-45',
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
    FOCUS,
  ],
  {
    variants: {
      variant: {
        // a segment: muted text; the pressed one sits on a surface pill with a hairline (the pill
        // is drawn by ToggleGroup so it can slide; a lone Toggle draws it itself)
        segment:
          'min-h-tap min-w-[56px] rounded-full px-4 text-sm font-bold text-muted data-on:text-ink',
        // a filter chip: well, ink when on
        chip: 'min-h-tap rounded-full bg-well px-3 text-sm font-bold text-ink data-on:bg-ink data-on:text-background',
        // one number of a number picker
        number:
          'min-h-[56px] rounded-md bg-surface font-display text-num-row font-extrabold text-ink tabular-nums data-on:bg-ink data-on:text-background',
      },
    },
    defaultVariants: { variant: 'segment' },
  },
);

function Toggle({
  className,
  variant = 'segment',
  ...props
}: React.ComponentProps<typeof TogglePrimitive.Root> & VariantProps<typeof toggleVariants>) {
  return (
    <TogglePrimitive.Root
      data-slot="toggle"
      className={cn(
        toggleVariants({ variant }),
        variant === 'segment' &&
          'data-on:bg-surface data-on:shadow-[inset_0_0_0_1.5px_var(--hairline)]',
        className,
      )}
      {...props}
    />
  );
}

export { Toggle, toggleVariants };
