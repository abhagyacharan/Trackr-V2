import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/cn';

// shadcn/ui alert, restyled to the prototypes' .banner/.form-error: a well block, the icon
// coloured by tone, a bold first line and a muted second line, an optional action at the end.
const alertVariants = cva(
  [
    'group/alert flex w-full items-start gap-3 rounded-md bg-well px-4 py-3 text-left text-sm font-semibold text-ink',
    "has-data-[slot=alert-action]:items-center has-data-[slot=alert-action]:pr-2 [&>svg]:mt-px [&>svg]:shrink-0 [&>svg:not([class*='size-'])]:size-5",
  ],
  {
    variants: {
      tone: {
        neutral: '',
        info: '',
        warning: '[&>svg]:text-warning',
        bad: '[&>svg]:text-bad',
        act: '[&>svg]:text-act',
        good: '[&>svg]:text-good',
      },
      variant: {
        // a block on the well (banners, form errors)
        default: '',
        // a card on the surface (the error card: "Couldn't load Today", Try again)
        card: 'grid justify-items-start gap-1 bg-surface py-5 [&>svg]:hidden',
        // the thin full-width bar at the top of a screen ("Offline")
        bar: 'min-h-[36px] items-center gap-2 rounded-none py-0 font-bold [&>svg]:mt-0',
      },
    },
    defaultVariants: { tone: 'neutral', variant: 'default' },
  },
);

function Alert({
  className,
  tone,
  variant,
  role = 'alert',
  ...props
}: React.ComponentProps<'div'> & VariantProps<typeof alertVariants>) {
  return (
    <div
      data-slot="alert"
      role={role}
      className={cn(alertVariants({ tone, variant }), className)}
      {...props}
    />
  );
}

/** Holds the title and description beside the icon. */
function AlertContent({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="alert-content"
      className={cn('min-w-0 flex-1 leading-[var(--leading-sm)]', className)}
      {...props}
    />
  );
}

function AlertTitle({ className, ...props }: React.ComponentProps<'p'>) {
  return (
    <p
      data-slot="alert-title"
      className={cn(
        'font-bold group-data-[variant=card]/alert:text-base group-data-[variant=card]/alert:font-extrabold',
        className,
      )}
      {...props}
    />
  );
}

function AlertDescription({ className, ...props }: React.ComponentProps<'p'>) {
  return (
    <p
      data-slot="alert-description"
      className={cn('mt-[2px] font-medium text-muted', className)}
      {...props}
    />
  );
}

function AlertAction({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="alert-action"
      className={cn('flex shrink-0 items-center gap-2', className)}
      {...props}
    />
  );
}

export { Alert, AlertContent, AlertTitle, AlertDescription, AlertAction, alertVariants };
