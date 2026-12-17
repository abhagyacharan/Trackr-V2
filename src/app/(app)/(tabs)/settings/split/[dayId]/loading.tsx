import { SkeletonMark } from '@/components/ui/fade-in';
import { Skeleton } from '@/components/ui/skeleton';
import { SubPage } from '@/modules/split/components/sub-page';

export default function Loading() {
  return (
    <SubPage title="Split day" backHref="/settings/split" backLabel="Split">
      <div
        aria-busy="true"
        aria-label="Loading the day"
        className="grid gap-[2px] overflow-hidden rounded-md bg-background"
      >
        <SkeletonMark />
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex min-h-[56px] items-center gap-3 bg-surface px-4 py-2">
            <Skeleton className="size-[36px]" />
            <Skeleton className="h-4 w-[170px]" />
          </div>
        ))}
      </div>
    </SubPage>
  );
}
