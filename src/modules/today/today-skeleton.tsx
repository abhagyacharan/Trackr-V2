import { ShellPanel } from '@/components/shell/shell-panel';
import { SkeletonMark } from '@/components/ui/fade-in';
import { Skeleton } from '@/components/ui/skeleton';
import { ReadyCardSkeleton } from './components/ready-card';

const BLOCK = 'rounded-md bg-surface';

function Tiles() {
  return (
    <div className="grid grid-cols-2 gap-2">
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className={`h-[48px] ${BLOCK}`} />
      ))}
    </div>
  );
}

function Rows({ wide }: { wide: boolean }) {
  return (
    <div className="grid gap-[2px] overflow-hidden rounded-md bg-background">
      {Array.from({ length: 5 }, (_, i) => (
        <div
          key={i}
          aria-hidden="true"
          className="grid min-h-row grid-cols-[minmax(0,1fr)_auto] items-center gap-[10px] bg-surface px-[14px] py-2"
        >
          <div>
            <Skeleton className={`h-[14px] ${wide ? 'w-[220px]' : 'w-[170px]'}`} />
            <Skeleton className="mt-2 h-[11px] w-[120px]" />
          </div>
          <Skeleton className="h-[26px] w-[64px]" />
        </div>
      ))}
    </div>
  );
}

/** 1a "Loading": static grey shapes in the layout of the filled screen (nothing loops), the
 * streak card and the habit tiles included; the Ready card's shape when `ready` (M7: the user is
 * known to have one). */
export function TodaySkeleton({ ready = false }: { ready?: boolean }) {
  return (
    <>
      <SkeletonMark />
      <ShellPanel>
        <div aria-hidden="true">
          <Skeleton className="h-[14px] w-[140px]" />
          <Skeleton className="mt-3 h-[96px] w-[240px]" />
          <Skeleton className={`mt-[22px] h-[118px] ${BLOCK}`} />
          <Skeleton className="mt-[28px] mb-[10px] h-[20px] w-[80px]" />
          <Tiles />
        </div>
      </ShellPanel>
      <div role="status" aria-busy="true" aria-label="Loading Today">
        {/* phone */}
        <div className="lg:hidden">
          <div className="flex items-end gap-[10px] px-1">
            <Skeleton className="h-[56px] w-[170px]" />
            <Skeleton className="ml-auto h-[44px] w-[96px] rounded-md" />
          </div>
          <Skeleton className={`mt-4 h-[110px] ${BLOCK}`} />
          {ready ? <ReadyCardSkeleton className="mt-2" /> : null}
          <div className="mx-1 mt-5 mb-2">
            <Skeleton className="h-[20px] w-[80px]" />
          </div>
          <Tiles />
          <div className="mx-1 mt-5 mb-2">
            <Skeleton className="h-[20px] w-[96px]" />
          </div>
          <Rows wide={false} />
        </div>
        {/* desktop */}
        <div className="hidden lg:block">
          <div className="mb-6 flex min-h-[48px] items-center">
            <Skeleton className="h-[40px] w-[180px]" />
          </div>
          <div className="grid grid-cols-[minmax(0,680px)_340px] items-start gap-[40px]">
            <Rows wide />
            <div>
              <Skeleton className={`h-[104px] ${BLOCK}`} />
              {ready ? <ReadyCardSkeleton className="mt-2" /> : null}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
