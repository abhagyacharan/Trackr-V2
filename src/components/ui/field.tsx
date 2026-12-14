import * as React from 'react';
import { CircleAlert } from '@/components/icons';
import { cn } from '@/lib/cn';
import { FOCUS } from './styles';

export type FieldProps = Omit<React.ComponentProps<'input'>, 'size'> & {
  label: string;
  hint?: string;
  /** Words, not colour alone: the text says what is wrong and how to fix it. */
  error?: string;
  /** Wrapper classes (the input keeps its own look). */
  className?: string;
  /** Content laid over the input's right edge (the password toggle). */
  adornment?: React.ReactNode;
};

export function Field({
  label,
  hint,
  error,
  className,
  adornment,
  id: idProp,
  'aria-describedby': describedByProp,
  ...input
}: FieldProps) {
  const autoId = React.useId();
  const id = idProp ?? autoId;
  const messageId = `${id}-message`;
  const describedBy = cn((error || hint) && messageId, describedByProp) || undefined;
  return (
    <div className={cn('grid gap-2', className)}>
      <label htmlFor={id} className="text-sm font-bold text-ink">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          {...input}
          className={cn(
            'h-tap-big w-full rounded-md bg-well px-4 text-base text-ink placeholder:text-muted disabled:opacity-45',
            FOCUS,
            error && 'shadow-[inset_0_0_0_2px_var(--bad)]',
            adornment && 'pr-16',
          )}
        />
        {adornment}
      </div>
      {error ? (
        <p id={messageId} className="flex items-start gap-2 text-sm font-semibold text-bad">
          <CircleAlert size={18} className="mt-px shrink-0" />
          {error}
        </p>
      ) : hint ? (
        <p id={messageId} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
