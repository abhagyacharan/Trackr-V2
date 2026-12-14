import { cn } from '@/lib/cn';

/**
 * shadcn/ui skeleton, restyled: a static placeholder (nothing loops, DESIGN.md "Motion").
 * Size it with className: `h-4 w-40`, or `bg-surface rounded-md` for a block.
 */
function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn('rounded-sm bg-well', className)}
      {...props}
    />
  );
}

export { Skeleton };
