import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, CircleAlert, TriangleAlert } from '@/components/icons';
import { Alert, AlertContent, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { FOCUS } from '@/components/ui/styles';
import { cn } from '@/lib/cn';

export type StepNumber = 1 | 2 | 3 | 4;

/**
 * The page's frame: a column like the sign-in pages (440 px on desktop; 560 px for the editor,
 * `wide`). The buttons sit in the lower half on the phone (`OnbFoot`).
 */
export function OnboardingFrame({
  wide = false,
  children,
}: {
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex flex-1 flex-col px-6 pb-8 lg:flex-none lg:px-0 lg:pb-0',
        wide ? 'lg:w-[560px]' : 'lg:w-[440px]',
      )}
    >
      {children}
    </div>
  );
}

/** Back (not on the first step) and the four-segment progress bar with "Step n of 4". */
export function OnboardingTop({ step, backHref }: { step: StepNumber; backHref?: string }) {
  return (
    <div className="-mx-3 mb-4 flex min-h-[56px] items-center lg:-mt-2">
      {backHref ? (
        <Link
          href={backHref}
          aria-label="Back"
          className={cn(
            'grid size-tap shrink-0 place-items-center rounded-full text-ink transition-transform duration-fast ease-out active:scale-[.98]',
            FOCUS,
          )}
        >
          <ArrowLeft aria-hidden="true" />
        </Link>
      ) : (
        <span className="w-tap shrink-0" />
      )}
      <div className="flex flex-1 items-center gap-3 px-3">
        <div aria-hidden="true" className="flex flex-1 gap-[6px]">
          {([1, 2, 3, 4] as const).map((i) => (
            <i
              key={i}
              className={cn('h-[6px] flex-1 rounded-[3px] bg-hairline', i <= step && 'bg-ink')}
            />
          ))}
        </div>
        <span className="text-sm font-bold whitespace-nowrap text-muted">Step {step} of 4</span>
      </div>
    </div>
  );
}

export function OnboardingHeading({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <>
      <h1 className="font-display text-head-auth font-black tracking-[.005em] uppercase">
        {title}
      </h1>
      {children ? <p className="mt-3 text-base text-muted">{children}</p> : null}
    </>
  );
}

/** The lower half: buttons near the thumb on a phone, straight after the form on desktop. */
export function OnboardingFoot({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn('mt-auto grid gap-3 pt-6 lg:mt-0 lg:pt-8', className)}>{children}</div>;
}

/** A save error above the button: words, never colour alone. Announced when it appears. */
export function OnboardingNote({
  tone = 'bad',
  title,
  children,
}: {
  tone?: 'bad' | 'warning';
  title: string;
  children?: React.ReactNode;
}) {
  const Icon = tone === 'warning' ? TriangleAlert : CircleAlert;
  return (
    <Alert tone={tone}>
      <Icon aria-hidden="true" />
      <AlertContent>
        <AlertTitle>{title}</AlertTitle>
        {children ? <AlertDescription>{children}</AlertDescription> : null}
      </AlertContent>
    </Alert>
  );
}
