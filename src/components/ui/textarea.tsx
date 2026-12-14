import * as React from 'react';
import { cn } from '@/lib/cn';
import { FOCUS } from './styles';

/** shadcn/ui textarea, restyled like Input. */
function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'min-h-24 flex field-sizing-content w-full rounded-md bg-well px-4 py-3 text-base text-ink placeholder:text-muted',
        'disabled:cursor-not-allowed disabled:opacity-45 aria-invalid:shadow-[inset_0_0_0_2px_var(--bad)]',
        FOCUS,
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
