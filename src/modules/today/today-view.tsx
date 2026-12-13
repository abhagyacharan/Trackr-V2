import { LoadedBar } from '@/components/loaded-bar';
import { AppShell } from '@/components/shell/app-shell';
import { HabitsArea } from './habits-area';
import { VerifyBanner } from './verify-banner';

// Every account is in the "No split yet" state until onboarding exists (M1), and daysPerWeek is
// null until then, so the streak target shown is 4. Replace with the profile's value in M1.
const DEFAULT_TARGET = 4;
const NO_DAYS = [false, false, false, false, false, false, false];

const H2 = 'font-display font-black uppercase';

/** 1a Today, state "No split" (+ "Verify email" when the address is unconfirmed). */
export function TodayView({
  date,
  email,
  verified,
}: {
  date: { short: string; long: string };
  email: string;
  verified: boolean;
}) {
  return (
    <AppShell
      active="today"
      panel={
        <>
          <p className="text-sm text-muted">{date.long}</p>
          <h1 className={`${H2} text-3xl leading-[.86]`}>Today</h1>
          <HabitsArea />
        </>
      }
    >
      {/* phone header; on desktop the date and title live in the panel */}
      <div className="flex flex-wrap items-end gap-[10px] px-1 lg:hidden">
        <h1 className={`${H2} min-w-0 text-2xl leading-[.86] tracking-[.005em] break-words`}>
          Today
        </h1>
        <p className="pb-[2px] text-sm leading-[1.25] text-muted">
          <b className="text-ink">No split yet</b>
          <br />
          {date.short}
        </p>
      </div>

      {verified ? null : (
        <VerifyBanner email={email} className="mt-[14px] lg:mt-0 lg:mb-5 lg:max-w-[680px]" />
      )}

      <LoadedBar
        className="mt-[14px] lg:hidden"
        weeks={0}
        done={0}
        target={DEFAULT_TARGET}
        days={NO_DAYS}
      />
      <div className="lg:hidden">
        <HabitsArea />
      </div>

      <div className="mb-6 hidden min-h-12 items-center lg:flex">
        <h2 className={`${H2} text-head-desk leading-none`}>Workout</h2>
      </div>
      <div className="mt-5 lg:mt-0 lg:max-w-[680px]">
        <div className="grid justify-items-start gap-1 rounded-md bg-surface px-4 py-5">
          <p className="text-base font-extrabold">Set up your split</p>
          <p className="text-sm text-muted">
            Add the days you train, in order. Trackr shows the next one here and waits when you skip
            a day.
          </p>
        </div>
      </div>
    </AppShell>
  );
}
