import { TabRootPage } from '@/components/shell/tab-root-page';
import { SkeletonMark } from '@/components/ui/fade-in';
import { Skeleton } from '@/components/ui/skeleton';

/** 4a while it loads: the account card, then the groups as blocks of rows. */
export default function Loading() {
  const group = (rows: number) => (
    <div className="mt-2 grid gap-[2px] overflow-hidden rounded-md bg-background">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-[56px] rounded-none bg-surface" />
      ))}
    </div>
  );
  const card = <Skeleton className="h-[96px] rounded-md bg-surface" />;
  return (
    <TabRootPage title="Settings" panel={<div className="mt-6">{card}</div>}>
      <div aria-hidden="true" className="lg:max-w-[680px]">
        <SkeletonMark />
        <div className="mt-4 lg:hidden">{card}</div>
        <div className="mt-6">{group(3)}</div>
        <div className="mt-6">{group(3)}</div>
        <div className="mt-6">{group(1)}</div>
        <div className="mt-6">{group(5)}</div>
        <div className="mt-6">{group(2)}</div>
      </div>
    </TabRootPage>
  );
}
