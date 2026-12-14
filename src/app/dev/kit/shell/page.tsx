import { notFound } from 'next/navigation';
import { LoadedBar } from '@/components/loaded-bar';
import { AppShell } from '@/components/shell/app-shell';
import { ShellPanel } from '@/components/shell/shell-panel';
import { Banner } from '@/components/ui/banner';

export const metadata = { title: 'Shell (dev)', robots: { index: false } };

/** The shell outside the tabs: no tab is active (the kit page shows the island with one). */
export default function ShellDemo() {
  if (process.env.NODE_ENV === 'production') notFound();
  const week = [true, false, false, true, false, false, false];
  return (
    <AppShell>
      <ShellPanel>
        <p className="text-sm text-muted">Sunday 13 December</p>
        <h1 className="font-display text-3xl leading-[.86] font-black uppercase">Today</h1>
        <LoadedBar className="mt-5" weeks={3} done={2} target={4} days={week} today={6} />
      </ShellPanel>
      <div className="flex flex-wrap items-end gap-3 px-1 lg:hidden">
        <h1 className="font-display text-2xl leading-[.86] font-black uppercase">Today</h1>
        <p className="text-sm text-muted">
          <b className="text-ink">No split yet</b>
          <br />
          Sun 13 Dec
        </p>
      </div>
      <LoadedBar className="mt-4 lg:hidden" weeks={3} done={2} target={4} days={week} today={6} />
      <Banner tone="info" className="mt-4" action={{ label: 'Kit', href: '/dev/kit' }}>
        <p>Shell demo</p>
        <p>Scroll the page: the island stays put.</p>
      </Banner>
      <div className="mt-4 grid gap-2">
        {Array.from({ length: 14 }, (_, i) => (
          <div key={i} className="rounded-md bg-surface px-4 py-4 text-base font-bold">
            Row {i + 1}
          </div>
        ))}
      </div>
    </AppShell>
  );
}
