import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import { cn } from '@/lib/cn';
import { Separator } from './separator';
import { FOCUS } from './styles';

// shadcn/ui item, restyled to the prototypes' .list/.row: rows on the surface, separated by
// 2 px gaps of background colour (not lines), lead icon on the well, name over a muted sub line.

/** The list: rows with 2 px background gaps, rounded as one block. */
function ItemGroup({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      role="list"
      data-slot="item-group"
      className={cn(
        'group/item-group grid gap-[2px] overflow-hidden rounded-md bg-background *:bg-surface',
        className,
      )}
      {...props}
    />
  );
}

function ItemSeparator({ className, ...props }: React.ComponentProps<typeof Separator>) {
  return (
    <Separator
      data-slot="item-separator"
      orientation="horizontal"
      className={cn('my-2', className)}
      {...props}
    />
  );
}

const itemVariants = cva(
  [
    'group/item flex w-full items-center gap-3 text-left text-base text-ink no-underline',
    'aria-disabled:opacity-50',
    FOCUS,
    'focus-visible:-outline-offset-3',
  ],
  {
    variants: {
      variant: {
        default: 'bg-surface',
        well: 'bg-well',
        // a choice card (0h units, 0j split): 64 px, rounded, outlined in ink when checked
        choice:
          'rounded-md bg-surface aria-checked:shadow-[inset_0_0_0_2px_var(--ink)] data-checked:shadow-[inset_0_0_0_2px_var(--ink)]',
      },
      size: {
        // settings rows (56 px)
        default: 'min-h-[56px] px-4 py-2',
        // exercise rows (60 px), 14 px sides
        row: 'min-h-row px-[14px] py-2',
        choice: 'min-h-dock px-4 py-3',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

function Item({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  ...props
}: React.ComponentProps<'div'> & VariantProps<typeof itemVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : 'div';
  return (
    <Comp
      data-slot="item"
      data-variant={variant}
      data-size={size}
      className={cn(itemVariants({ variant, size }), className)}
      {...props}
    />
  );
}

const itemMediaVariants = cva('flex shrink-0 items-center justify-center text-muted', {
  variants: {
    variant: {
      default: '',
      // the 36 px lead square on the well
      icon: 'size-[36px] rounded-sm bg-well',
    },
  },
  defaultVariants: { variant: 'default' },
});

function ItemMedia({
  className,
  variant = 'default',
  ...props
}: React.ComponentProps<'div'> & VariantProps<typeof itemMediaVariants>) {
  return (
    <div
      data-slot="item-media"
      data-variant={variant}
      className={cn(itemMediaVariants({ variant }), className)}
      {...props}
    />
  );
}

function ItemContent({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="item-content" className={cn('min-w-0 flex-1', className)} {...props} />;
}

function ItemTitle({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="item-title"
      className={cn('leading-[1.25] font-bold [overflow-wrap:anywhere]', className)}
      {...props}
    />
  );
}

function ItemDescription({ className, ...props }: React.ComponentProps<'p'>) {
  return (
    <p
      data-slot="item-description"
      className={cn('mt-[2px] text-sm text-muted', className)}
      {...props}
    />
  );
}

function ItemActions({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="item-actions"
      className={cn('flex shrink-0 items-center gap-2 text-muted', className)}
      {...props}
    />
  );
}

function ItemHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="item-header"
      className={cn('flex basis-full items-center justify-between gap-2', className)}
      {...props}
    />
  );
}

function ItemFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="item-footer"
      className={cn('flex basis-full items-center justify-between gap-2', className)}
      {...props}
    />
  );
}

export {
  Item,
  ItemMedia,
  ItemContent,
  ItemActions,
  ItemGroup,
  ItemSeparator,
  ItemTitle,
  ItemDescription,
  ItemHeader,
  ItemFooter,
  itemVariants,
};
