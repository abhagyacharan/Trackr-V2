import { SkeletonMark } from '@/components/ui/fade-in';
import { Skeleton } from '@/components/ui/skeleton';

// Shown while an auth page reads its query and session: the shape of a screen, nothing moving.
export default function Loading() {
  return (
    <div aria-busy="true" className="flex flex-1 flex-col">
      <SkeletonMark />
      <Skeleton className="mb-4 h-[56px] w-[128px]" />
      <Skeleton className="h-[44px] w-3/4" />
      <Skeleton className="mt-3 h-12 w-full" />
      <div className="mt-auto grid gap-3 pt-6">
        <Skeleton className="h-[56px] w-full rounded-full" />
        <Skeleton className="h-[56px] w-full rounded-full" />
      </div>
    </div>
  );
}
