import { SkeletonMark } from '@/components/ui/fade-in';
import { Skeleton } from '@/components/ui/skeleton';
import { SubPage } from '@/modules/split/components/sub-page';

export default function Loading() {
  return (
    <SubPage title="Split">
      <div
        aria-busy="true"
        aria-label="Loading your split"
        className="grid gap-[2px] overflow-hidden rounded-md bg-background"
      >
        <SkeletonMark />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex min-h-[56px] items-center gap-3 bg-surface px-4 py-2">
            <Skeleton className="size-[36px]" />
            <div className="grid flex-1 gap-2">
              <Skeleton className="h-4 w-[110px]" />
              <Skeleton className="h-[11px] w-[80px]" />
            </div>
          </div>
        ))}
      </div>
    </SubPage>
  );
}
