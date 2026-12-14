import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import { cn } from '@/lib/cn';
import { FOCUS } from './styles';

// shadcn/ui badge, restyled to the prototypes' .chip and .chip-pr.
const badgeVariants = cva(
  [
    'inline-flex w-fit shrink-0 items-center justify-center gap-[6px] whitespace-nowrap',
    "[&>svg]:pointer-events-none [&>svg:not([class*='size-'])]:size-4",
    FOCUS,
  ],
  {
    variants: {
      variant: {
        // a chip on the well
        default: 'min-h-8 rounded-full bg-well px-3 text-sm font-bold text-ink',
        // an outlined chip (not chosen, not yet)
        outline:
          'min-h-8 rounded-full px-3 text-sm font-bold text-muted shadow-[inset_0_0_0_1.5px_var(--hairline)]',
        // waiting to sync, reconnect
        warning:
          'min-h-8 rounded-full px-3 text-sm font-bold text-warning shadow-[inset_0_0_0_1.5px_currentColor]',
        // the PR tag: solid plate red, display type
        pr: 'min-h-6 rounded-sm bg-pr-fill px-2 font-display text-sm font-black tracking-[.04em] text-on-pr',
        // a small yellow-text tag ("Recommended")
        tag: 'text-xs font-extrabold text-accent-ink',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

function Badge({
  className,
  variant = 'default',
  asChild = false,
  ...props
}: React.ComponentProps<'span'> & VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : 'span';
  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
