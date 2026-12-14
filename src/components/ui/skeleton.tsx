import { cn } from '@/lib/cn';

/** A static placeholder (nothing loops). Size it with className: `h-4 w-40`, or `bg-surface rounded-md` for a block. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn('rounded-sm bg-well', className)} />;
}
