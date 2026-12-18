import * as React from 'react';
import Link from 'next/link';
import { Wordmark } from '@/components/shell/wordmark';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { AuthFoot, Lede } from '@/modules/auth/components/chrome';
import { HiSignOut } from './hi-sign-out';
import { OnboardingFrame } from './onboarding-chrome';

const AHEAD: [string, string][] = [
  ['How you train', 'Experience, goal and days a week'],
  ['Pick a split', 'A template you can change any time'],
  ['Log your first set', "Today shows what's next"],
];

/** A name this long gets the smaller heading so it wraps instead of running off the screen. */
const LONG_NAME = 9;

/** The barbell with the first plate going on (it fills once; reduced motion draws it filled). */
function Bar() {
  return (
    <svg
      viewBox="0 0 150 64"
      role="img"
      aria-label="An empty barbell with your first plate going on"
      className="mt-2 mb-8 block h-auto w-full max-w-[330px]"
    >
      <rect x="0" y="29" width="150" height="6" rx="3" fill="var(--muted)" opacity=".55" />
      <rect x="14" y="22" width="8" height="20" rx="2" fill="var(--muted)" />
      <rect
        x="27"
        y="3"
        width="15"
        height="58"
        rx="4"
        fill="none"
        stroke="var(--accent)"
        strokeWidth="2"
        strokeDasharray="4 3"
      />
      <rect
        x="26"
        y="32"
        width="17"
        height="30"
        rx="4"
        fill="var(--accent)"
        className="animate-plate-fill"
      />
    </svg>
  );
}

/**
 * 0w Hi: the step between a new account and 0h. `name` is the first name, or null for "Hi there".
 * One primary (Set up my training); Sign out is small, for the wrong account.
 */
export function Hi({ name }: { name: string | null }) {
  const who = name ?? 'there';
  return (
    <OnboardingFrame>
      <div className="-mx-3 mb-4 flex min-h-[56px] items-center justify-between lg:-mt-2">
        <Wordmark className="pl-3" />
        <HiSignOut />
      </div>
      <Bar />
      <h1
        className={cn(
          'font-display font-black tracking-[.005em] [overflow-wrap:anywhere] uppercase',
          who.length > LONG_NAME ? 'text-xl' : 'text-head-auth',
        )}
      >
        Hi {who}
      </h1>
      <Lede>
        Welcome to Trackr. <b>About a minute of setup</b> and Today will know what you train next.
      </Lede>
      <ol className="mt-8 grid gap-[2px]">
        {AHEAD.map(([title, sub], i) => (
          <li
            key={title}
            className="flex min-h-[64px] items-center gap-4 bg-surface px-4 py-3 first:rounded-t-md last:rounded-b-md"
          >
            <span
              aria-hidden="true"
              className="w-5 flex-none text-center font-display text-xl leading-none font-black text-accent-ink"
            >
              {i + 1}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-bold">{title}</span>
              <span className="block text-sm text-muted">{sub}</span>
            </span>
          </li>
        ))}
      </ol>
      <AuthFoot>
        <Button asChild pill block>
          <Link href="/onboarding/about">Set up my training</Link>
        </Button>
      </AuthFoot>
    </OnboardingFrame>
  );
}
