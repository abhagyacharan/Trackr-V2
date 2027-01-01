import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, CircleAlert, CircleCheck, TriangleAlert } from '@/components/icons';
import { Wordmark } from '@/components/shell/app-shell';
import { FOCUS } from '@/components/ui/styles';
import { cn } from '@/lib/cn';

/** The top row: a back arrow, or the wordmark on the welcome screen. */
export function AuthTop({ back, onBack }: { back?: string; onBack?: () => void }) {
  const style = cn(
    'grid size-tap place-items-center rounded-full text-ink transition-transform duration-fast ease-out active:scale-[.98]',
    FOCUS,
  );
  return (
    <div className="-mx-3 mb-4 flex min-h-[56px] items-center justify-between lg:-mt-2">
      {onBack ? (
        <button type="button" aria-label="Back" onClick={onBack} className={style}>
          <ArrowLeft />
        </button>
      ) : back ? (
        <Link href={back} aria-label="Back" className={style}>
          <ArrowLeft />
        </Link>
      ) : (
        <Wordmark className="pl-3" />
      )}
    </div>
  );
}

export function AuthHeading({ children }: { children: React.ReactNode }) {
  return (
    <h1 className="font-display text-head-auth font-black tracking-[.005em] uppercase">
      {children}
    </h1>
  );
}

export function Lede({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn('mt-3 text-base text-muted [&_b]:font-bold [&_b]:text-ink', className)}>
      {children}
    </p>
  );
}

/** An email address inside running text. */
export function MailAddr({ children }: { children: React.ReactNode }) {
  return <span className="font-extrabold [overflow-wrap:anywhere] text-ink">{children}</span>;
}

/** The round icon above a heading (0c, 0f expired, 0g). */
export function BigIcon({
  children,
  tone = 'well',
}: {
  children: React.ReactNode;
  tone?: 'well' | 'good';
}) {
  return (
    <div
      className={cn(
        'mb-5 grid size-[56px] place-items-center rounded-full [&_svg]:size-[28px]',
        tone === 'good' ? 'bg-good text-on-good' : 'bg-well',
      )}
    >
      {children}
    </div>
  );
}

/** The form's body: fields, spaced like the prototypes (`.form`). */
export function FormBody({ children }: { children: React.ReactNode }) {
  return <div className="mt-[28px] grid gap-5">{children}</div>;
}

/** The lower half: buttons near the thumb on a phone, straight after the form on desktop. */
export function AuthFoot({ children }: { children: React.ReactNode }) {
  return <div className="mt-auto grid gap-3 pt-6 lg:mt-0 lg:pt-8">{children}</div>;
}

/** The line between Google and the email form. */
export function Or({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 text-sm font-semibold text-muted before:h-[2px] before:flex-1 before:bg-hairline after:h-[2px] after:flex-1 after:bg-hairline">
      {children}
    </div>
  );
}

/** The small line under the buttons: "Have an account? Sign in". */
export function Alt({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-center text-sm text-muted [&_a]:inline-flex [&_a]:min-h-tap [&_a]:items-center [&_a]:px-1 [&_a]:font-bold [&_a]:text-ink [&_a]:underline [&_a]:underline-offset-[3px]">
      {children}
    </p>
  );
}

export type NoteTone = 'bad' | 'warn' | 'good';

/** A message box above the button (the prototypes' `.form-error`). */
export function FormNote({
  tone = 'bad',
  title,
  children,
  className,
}: {
  tone?: NoteTone;
  title: string;
  children?: React.ReactNode;
  className?: string;
}) {
  const Icon = tone === 'good' ? CircleCheck : tone === 'warn' ? TriangleAlert : CircleAlert;
  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-md bg-well px-4 py-3 text-sm font-semibold',
        className,
      )}
    >
      <Icon
        className={cn(
          'mt-px shrink-0',
          tone === 'bad' && 'text-bad',
          tone === 'warn' && 'text-warning',
          tone === 'good' && 'text-good',
        )}
      />
      <div>
        <p>{title}</p>
        {children ? <p className="mt-[2px] font-medium text-muted">{children}</p> : null}
      </div>
    </div>
  );
}

/** The live region around a form's error, so a screen reader hears it appear. */
export function Announce({ children }: { children?: React.ReactNode }) {
  return (
    <div aria-live="polite" className="contents">
      {children}
    </div>
  );
}
