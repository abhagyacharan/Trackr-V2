import * as React from 'react';
import { cn } from '@/lib/cn';
import { FOCUS } from './styles';

/** shadcn/ui input, restyled: 52 px well, 17 px text (iOS does not zoom at 16 px and up). */
function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'h-tap-big w-full min-w-0 rounded-md bg-well px-4 text-base text-ink placeholder:text-muted',
        'disabled:cursor-not-allowed disabled:opacity-45',
        'aria-invalid:shadow-[inset_0_0_0_2px_var(--bad)]',
        FOCUS,
        className,
      )}
      {...props}
    />
  );
}

export { Input };
