import { ShellPanel } from '@/components/shell/shell-panel';
import { SkeletonMark } from '@/components/ui/fade-in';
import { Skeleton } from '@/components/ui/skeleton';

const TITLE = 'font-display text-2xl leading-[.86] font-black tracking-[.005em] text-ink uppercase';

function Rows({ n }: { n: number }) {
  return (
    <div className="grid gap-[2px] overflow-hidden rounded-md bg-background">
      {Array.from({ length: n }, (_, i) => (
        <div
          key={i}
          aria-hidden="true"
          className="grid min-h-[64px] grid-cols-[minmax(0,1fr)_72px_76px] items-center gap-3 bg-surface px-[14px] py-2"
        >
          <div>
            <Skeleton className="h-[14px] w-[150px]" />
            <Skeleton className="mt-2 h-[11px] w-[180px] max-w-full" />
          </div>
          <Skeleton className="h-[28px] w-[72px]" />
          <Skeleton className="ml-auto h-[28px] w-[48px]" />
        </div>
      ))}
    </div>
  );
}

/** 2a "Loading": static shapes in the layout of the filled screen (nothing loops). */
export function ProgressSkeleton() {
  return (
    <>
      <SkeletonMark />
      <ShellPanel>
        <h1 className={`${TITLE} leading-[.9]`}>Progress</h1>
        <Skeleton aria-hidden="true" className="mt-[22px] h-[150px] rounded-md bg-surface" />
      </ShellPanel>
      <h1 className={`${TITLE} px-1 lg:hidden`}>Progress</h1>
      <div role="status" aria-busy="true" aria-label="Loading progress">
        <div className="lg:hidden">
          <Skeleton className="mt-4 h-[150px] rounded-md bg-surface" />
          <div className="mx-1 mt-5 mb-2">
            <Skeleton className="h-[20px] w-[70px]" />
          </div>
          <Rows n={5} />
        </div>
        <div className="hidden lg:block">
          <div className="mb-6 flex min-h-12 items-center">
            <Skeleton className="h-[40px] w-[140px]" />
          </div>
          <div className="max-w-[680px]">
            <Rows n={6} />
          </div>
        </div>
      </div>
    </>
  );
}
