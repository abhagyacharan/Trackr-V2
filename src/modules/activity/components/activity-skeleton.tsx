import { ShellPanel } from '@/components/shell/shell-panel';
import { SkeletonMark } from '@/components/ui/fade-in';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';

const TITLE = 'font-display text-2xl font-black tracking-[.005em] text-ink uppercase';

/**
 * Four tile shapes, the sleep and heart row's (SK_SH) and the chart's (3a "Loading", "First
 * sync"): static, nothing loops.
 */
export function ActivityBlocks({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={className}>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-[96px] rounded-md bg-surface" />
        ))}
      </div>
      <div data-sk="sleep-heart" className="mt-5 grid grid-cols-2 gap-2 lg:grid-cols-[2fr_1fr_1fr]">
        <Skeleton className="col-span-2 h-[150px] rounded-md bg-surface lg:col-span-1" />
        <Skeleton className="h-[96px] rounded-md bg-surface" />
        <Skeleton className="h-[96px] rounded-md bg-surface" />
      </div>
      <Skeleton className="mt-3 h-[250px] rounded-md bg-surface" />
    </div>
  );
}

/** 3a "Loading": the title, then static shapes in the layout of the filled screen. */
export function ActivitySkeleton() {
  return (
    <>
      <SkeletonMark />
      <ShellPanel>
        <h1 className={cn(TITLE, 'leading-[.9]')}>Activity</h1>
        <Skeleton aria-hidden="true" className="mt-[6px] h-[17px] w-[140px]" />
      </ShellPanel>
      <h1 className={cn(TITLE, 'px-1 leading-[.86] lg:hidden')}>Activity</h1>
      <div
        role="status"
        aria-busy="true"
        aria-label="Loading activity"
        className="mt-4 lg:mt-0 lg:max-w-[960px]"
      >
        <ActivityBlocks />
      </div>
    </>
  );
}
