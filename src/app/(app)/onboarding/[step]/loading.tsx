import { SkeletonMark } from '@/components/ui/fade-in';
import { Skeleton } from '@/components/ui/skeleton';
import { OnboardingFrame } from '@/modules/onboarding/components/onboarding-chrome';

// One skeleton for every step: the step bar, a heading and four cards (0j's loading state).
export default function Loading() {
  return (
    <OnboardingFrame>
      <SkeletonMark />
      <div className="mb-4 flex min-h-[56px] items-center" aria-hidden="true">
        <Skeleton className="h-[6px] flex-1 rounded-full" />
      </div>
      <div role="status" aria-busy="true" aria-label="Loading">
        <Skeleton className="h-[42px] w-[220px]" />
        <Skeleton className="mt-3 h-4 w-[300px] max-w-full" />
        <div className="mt-6 grid gap-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[112px] rounded-md bg-surface p-4">
              <Skeleton className="h-5 w-[150px]" />
              <Skeleton className="mt-3 h-4 w-[210px] max-w-full" />
              <Skeleton className="mt-2 h-4 w-[250px] max-w-full" />
            </Skeleton>
          ))}
        </div>
      </div>
    </OnboardingFrame>
  );
}
