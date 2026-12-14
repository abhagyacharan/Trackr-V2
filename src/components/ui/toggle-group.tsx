'use client';

import * as React from 'react';
import { type VariantProps } from 'class-variance-authority';
import { motion } from 'motion/react';
import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui';
import { usePillTransition } from '@/components/motion';
import { cn } from '@/lib/cn';
import { toggleVariants } from './toggle';

// shadcn/ui toggle-group (Radix), restyled. `segment` (single) is the segmented control of 0i,
// 1e and 1b: its pressed pill slides between segments with Motion (the same pill as the tabs).
// `chip` (multiple) is the muscle filter of 1d and 1e; `number` is the days-a-week picker of 0i.

type Variant = NonNullable<VariantProps<typeof toggleVariants>['variant']>;

const ToggleGroupContext = React.createContext<{
  variant: Variant;
  value: string | string[] | undefined;
  pillId: string;
}>({ variant: 'segment', value: undefined, pillId: '' });

type RootProps = React.ComponentProps<typeof ToggleGroupPrimitive.Root>;

function ToggleGroup({
  className,
  variant = 'segment',
  block = false,
  children,
  ...props
}: RootProps & { variant?: Variant; block?: boolean }) {
  const pillId = React.useId();
  // Track the value here too (controlled or not) so the segment pill knows where to sit.
  const [inner, setInner] = React.useState<string | string[] | undefined>(
    props.defaultValue as string | string[] | undefined,
  );
  const controlled = props.value !== undefined;
  const value = controlled ? (props.value as string | string[]) : inner;
  const onValueChange = (next: string & string[]) => {
    if (!controlled) setInner(next);
    (props.onValueChange as ((v: string | string[]) => void) | undefined)?.(next);
  };
  return (
    <ToggleGroupPrimitive.Root
      data-slot="toggle-group"
      data-variant={variant}
      {...(props as RootProps)}
      onValueChange={onValueChange}
      className={cn(
        variant === 'segment' &&
          'inline-grid auto-cols-fr grid-flow-col gap-1 rounded-full bg-well p-1',
        variant === 'segment' && block && 'grid w-full',
        variant === 'chip' && 'flex flex-wrap gap-2',
        variant === 'number' && 'grid grid-cols-7 gap-[6px]',
        className,
      )}
    >
      <ToggleGroupContext.Provider value={{ variant, value, pillId }}>
        {children}
      </ToggleGroupContext.Provider>
    </ToggleGroupPrimitive.Root>
  );
}

function ToggleGroupItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  const { variant, value, pillId } = React.useContext(ToggleGroupContext);
  const transition = usePillTransition();
  const on = Array.isArray(value) ? value.includes(props.value) : value === props.value;
  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      className={cn(toggleVariants({ variant }), className)}
      {...props}
    >
      {variant === 'segment' && on ? (
        <motion.span
          layoutId={pillId}
          transition={transition}
          aria-hidden="true"
          className="absolute inset-0 rounded-full bg-surface shadow-[inset_0_0_0_1.5px_var(--hairline)]"
        />
      ) : null}
      <span className="relative inline-flex items-center gap-[6px]">{children}</span>
    </ToggleGroupPrimitive.Item>
  );
}

export { ToggleGroup, ToggleGroupItem };
