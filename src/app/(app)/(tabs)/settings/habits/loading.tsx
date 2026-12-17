import { SkeletonMark } from '@/components/ui/fade-in';
import { Skeleton } from '@/components/ui/skeleton';
import { SubPage } from '@/modules/split/components/sub-page';

/** 4d while the page loads: rows shaped like the filled list. */
export default function Loading() {
  return (
    <SubPage title="Habits">
      <div
        aria-busy="true"
        aria-label="Loading your habits"
        className="grid gap-[2px] overflow-hidden rounded-md bg-background"
      >
        <SkeletonMark />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex min-h-[56px] items-center gap-3 bg-surface px-4 py-2">
            <Skeleton className="h-4 w-[22px]" />
            <div className="grid flex-1 gap-2">
              <Skeleton className="h-4 w-[110px]" />
              <Skeleton className="h-[11px] w-[150px]" />
            </div>
          </div>
        ))}
      </div>
    </SubPage>
  );
}
