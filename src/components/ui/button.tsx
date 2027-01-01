import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import { cn } from '@/lib/cn';
import { Spinner } from './spinner';
import { FOCUS } from './styles';

// shadcn/ui button (radix-vega), restyled to Trackr's tokens (DESIGN.md "Buttons", _base.css .btn).
const buttonVariants = cva(
  [
    'group/button inline-flex shrink-0 items-center justify-center gap-2 font-bold whitespace-nowrap no-underline select-none',
    'transition-[transform,opacity] duration-fast ease-out active:scale-[.98]',
    'disabled:cursor-not-allowed disabled:opacity-45 aria-disabled:cursor-not-allowed aria-disabled:opacity-45',
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
    FOCUS,
  ],
  {
    variants: {
      variant: {
        // yellow: the one primary action per view; the edge is transparent in dark, a 1 px line in light
        primary: 'bg-accent text-on-accent shadow-[inset_0_0_0_1px_var(--accent-edge)]',
        secondary: 'bg-well text-ink',
        ghost: 'text-ink',
        danger: 'text-bad shadow-[inset_0_0_0_2px_var(--bad)]',
        // the one irreversible action (4i Delete forever): filled
        'danger-fill': 'bg-bad text-background',
        // Delete activity (3c, 3d): solid plate red, white text, in both themes
        delete: 'bg-pr-fill text-on-pr',
        // activity's own action (Connect / Reconnect Fitbit)
        act: 'bg-act-fill text-on-act',
        // yellow as text: "Show all" and other text actions
        link: 'text-accent-ink',
      },
      size: {
        md: 'min-h-12 rounded-md px-5 text-base',
        sm: 'min-h-tap rounded-md px-4 text-sm',
        // the tall main button (Log set, Start, auth, onboarding): square with soft corners like every
        // other button, no longer a pill (the maker, decisions 2027-01-01); the name stays for its callers
        pill: 'min-h-[calc(var(--tap-big)+var(--space-1))] rounded-md px-5 text-lg font-extrabold',
        // round, 44 px: back, close
        icon: 'size-tap rounded-full p-0',
        // round, 52 px: the sheet's steppers
        'icon-lg': 'size-tap-big rounded-full p-0',
      },
      block: { true: 'w-full', false: '' },
    },
    compoundVariants: [
      { variant: 'ghost', size: ['md', 'sm'], className: 'px-3' },
      { variant: 'link', size: ['md', 'sm'], className: 'px-2' },
    ],
    defaultVariants: { variant: 'primary', size: 'md', block: false },
  },
);

type Variants = VariantProps<typeof buttonVariants>;

export type ButtonProps = React.ComponentProps<'button'> & {
  variant?: NonNullable<Variants['variant']>;
  size?: NonNullable<Variants['size']>;
  /** Full width. */
  block?: boolean;
  /** The tall main button (the same as `size="pill"`). */
  pill?: boolean;
  /** Render the child (a Link or anchor) with the button's styles. */
  asChild?: boolean;
  /** Busy: disabled and aria-busy; the label stays and the busy mark follows it. */
  loading?: boolean;
  /** The busy mark: three dots after the label (default, as in the prototypes) or a spinner before it. */
  busyStyle?: 'dots' | 'spinner';
};

export function Button({
  variant = 'primary',
  size,
  block = false,
  pill = false,
  asChild = false,
  loading = false,
  busyStyle = 'dots',
  className,
  children,
  disabled,
  type,
  ...rest
}: ButtonProps) {
  const Comp = asChild ? Slot.Root : 'button';
  const off = Boolean(disabled || loading);
  const resolved = size ?? (pill ? 'pill' : 'md');
  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={resolved}
      {...(asChild ? {} : { type: type ?? 'button', disabled: off })}
      aria-busy={loading || undefined}
      aria-disabled={asChild && off ? true : undefined}
      className={cn(
        buttonVariants({ variant, size: resolved, block }),
        loading && 'cursor-progress',
        className,
      )}
      {...rest}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading && busyStyle === 'spinner' ? <Spinner /> : null}
          {children}
          {loading && busyStyle === 'dots' ? <Dots /> : null}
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

export { buttonVariants };
