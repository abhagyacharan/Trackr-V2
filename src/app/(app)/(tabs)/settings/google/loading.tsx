import { SkeletonMark } from '@/components/ui/fade-in';
import { Skeleton } from '@/components/ui/skeleton';
import { SubPage } from '@/modules/split/components/sub-page';

/** 4f while the page loads: the status card and the rows, as they will sit. */
export default function Loading() {
  return (
    <SubPage title="Fitbit" lede="Google and Fitbit">
      <div aria-busy="true" aria-label="Loading your Fitbit connection">
        <SkeletonMark />
        <div className="flex items-center gap-3 rounded-md bg-surface p-4">
          <Skeleton className="size-6 rounded-full" />
          <div className="grid gap-2">
            <Skeleton className="h-5 w-[140px]" />
            <Skeleton className="h-[13px] w-[220px]" />
          </div>
        </div>
        <div className="mt-3 grid gap-[2px] overflow-hidden rounded-md bg-background">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex min-h-[48px] items-center justify-between bg-surface px-4">
              <Skeleton className="h-4 w-[80px]" />
              <Skeleton className="h-4 w-[120px]" />
            </div>
          ))}
        </div>
      </div>
    </SubPage>
  );
}
