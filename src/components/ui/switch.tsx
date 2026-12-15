'use client';

import * as React from 'react';
import { Switch as SwitchPrimitive } from 'radix-ui';
import { cn } from '@/lib/cn';
import { FOCUS } from './styles';

/**
 * shadcn/ui switch (Radix, role="switch"), restyled to the prototypes' .switch .knob:
 * 52 × 32 on the well with a hairline, green when on. The hit area grows to 44 px.
 */
function Switch({ className, ...props }: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        'peer group/switch relative inline-flex h-8 w-[52px] shrink-0 items-center rounded-full bg-well shadow-[inset_0_0_0_2px_var(--hairline)]',
        'after:absolute after:-inset-[6px]',
        'transition-colors duration-fast ease-out data-checked:bg-good data-checked:shadow-none',
        'disabled:cursor-not-allowed disabled:opacity-45',
        FOCUS,
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block size-6 translate-x-1 rounded-full bg-muted transition-transform duration-fast ease-out data-checked:translate-x-[24px] data-checked:bg-on-good"
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
