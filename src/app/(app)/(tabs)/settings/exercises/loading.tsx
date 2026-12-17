import { SkeletonMark } from '@/components/ui/fade-in';
import { Skeleton } from '@/components/ui/skeleton';
import { SubPage } from '@/modules/split/components/sub-page';

/** 4e while the page loads: the search well and rows shaped like the filled list. */
export default function Loading() {
  return (
    <SubPage title="Exercises">
      <div aria-busy="true" aria-label="Loading your exercises">
        <SkeletonMark />
        <Skeleton className="mb-3 h-tap-big rounded-md" />
        <div className="grid gap-[2px] overflow-hidden rounded-md bg-background">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="flex min-h-[56px] items-center gap-3 bg-surface px-4 py-2">
              <Skeleton className="size-[36px]" />
              <div className="grid flex-1 gap-2">
                <Skeleton className="h-4 w-[150px]" />
                <Skeleton className="h-[11px] w-[110px]" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </SubPage>
  );
}
