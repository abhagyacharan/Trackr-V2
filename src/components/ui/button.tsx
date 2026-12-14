import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cn } from '@/lib/cn';
import { FOCUS } from './styles';

export type ButtonProps = React.ComponentProps<'button'> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'sm';
  /** Render the child (a Link or anchor) with the button's styles. */
  asChild?: boolean;
  /** Disabled and aria-busy; the label stays and three dots follow it. */
  loading?: boolean;
  /** The tall rounded button of the auth and onboarding screens. */
  pill?: boolean;
};

const VARIANT = {
  // yellow: the one primary action per view; the edge is transparent in dark, a 1 px line in light
  primary: 'bg-accent text-on-accent shadow-[inset_0_0_0_1px_var(--accent-edge)]',
  secondary: 'bg-well text-ink',
  ghost: 'text-ink px-3',
  danger: 'text-bad shadow-[inset_0_0_0_2px_var(--bad)]',
} as const;

export function Button({
  variant = 'primary',
  size = 'md',
  asChild = false,
  loading = false,
  pill = false,
  className,
  children,
  disabled,
  type,
  ...rest
}: ButtonProps) {
  const Comp = asChild ? Slot : 'button';
  const off = Boolean(disabled || loading);
  return (
    <Comp
      {...(asChild ? {} : { type: type ?? 'button', disabled: off })}
      aria-busy={loading || undefined}
      aria-disabled={asChild && off ? true : undefined}
      className={cn(
        'inline-flex min-h-12 items-center justify-center gap-2 rounded-md px-5 text-base font-bold whitespace-nowrap no-underline',
        'transition-[transform,opacity] duration-fast ease-out active:scale-[.98]',
        'disabled:cursor-not-allowed disabled:opacity-45 aria-disabled:cursor-not-allowed aria-disabled:opacity-45',
        FOCUS,
        VARIANT[variant],
        size === 'sm' && 'min-h-tap px-4 text-sm',
        pill && 'min-h-[calc(var(--tap-big)+var(--space-1))] rounded-full text-lg font-extrabold',
        loading && 'cursor-progress',
        className,
      )}
      {...rest}
    >
      {asChild ? (
        children
      ) : (
        <>
          {children}
          {loading ? <Dots /> : null}
        </>
      )}
    </Comp>
  );
}

function Dots() {
  return (
    <span aria-hidden="true" className="inline-flex gap-1">
      <i className="size-[6px] rounded-full bg-current opacity-50" />
      <i className="size-[6px] rounded-full bg-current opacity-75" />
      <i className="size-[6px] rounded-full bg-current" />
    </span>
  );
}
