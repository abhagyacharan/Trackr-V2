import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/cn';

// shadcn/ui empty, restyled to the prototypes' .empty: left-aligned, no big icon (DESIGN.md).
const emptyVariants = cva('grid w-full min-w-0 justify-items-start gap-1 rounded-md px-4 py-5', {
  variants: {
    variant: {
      // a surface card: "Set up your split"
      default: 'bg-surface',
      // a dashed outline: "No habits yet", "Push has no exercises yet"
      dashed: 'shadow-[inset_0_0_0_2px_var(--hairline)]',
    },
  },
  defaultVariants: { variant: 'default' },
});

function Empty({
  className,
  variant,
  ...props
}: React.ComponentProps<'div'> & VariantProps<typeof emptyVariants>) {
  return <div data-slot="empty" className={cn(emptyVariants({ variant }), className)} {...props} />;
}

function EmptyHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="empty-header" className={cn('grid gap-1', className)} {...props} />;
}

function EmptyMedia({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="empty-icon"
      className={cn('mb-2 grid size-tap place-items-center rounded-full bg-well', className)}
      {...props}
    />
  );
}

function EmptyTitle({ className, ...props }: React.ComponentProps<'p'>) {
  return (
    <p data-slot="empty-title" className={cn('text-base font-extrabold', className)} {...props} />
  );
}

function EmptyDescription({ className, ...props }: React.ComponentProps<'p'>) {
  return (
    <p
      data-slot="empty-description"
      className={cn('text-sm text-muted [&>a]:text-accent-ink [&>a]:underline', className)}
      {...props}
    />
  );
}

function EmptyContent({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="empty-content"
      className={cn('mt-3 flex flex-wrap items-center gap-2', className)}
      {...props}
    />
  );
}

export { Empty, EmptyHeader, EmptyTitle, EmptyDescription, EmptyContent, EmptyMedia };
