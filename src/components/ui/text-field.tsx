'use client';

import * as React from 'react';
import { cn } from '@/lib/cn';
import { Field, FieldDescription, FieldError, FieldLabel } from './field';
import { Input } from './input';
import { InputGroup, InputGroupAddon, InputGroupInput } from './input-group';

export type TextFieldProps = Omit<React.ComponentProps<'input'>, 'size'> & {
  label: string;
  hint?: string;
  /** Words, not colour alone: the text says what is wrong and how to fix it. */
  error?: string;
  /** Wrapper classes (the input keeps its own look). */
  className?: string;
  /** Content at the input's right edge, inside the well (the password's Show/Hide). */
  end?: React.ReactNode;
  /** Content at the input's left edge, inside the well (the search icon). */
  start?: React.ReactNode;
};

/**
 * One labelled text input: shadcn `field` + `label` + `input` (or `input-group` when it has
 * `start`/`end` content). The hint or the error is tied to the input with aria-describedby.
 */
export function TextField({
  label,
  hint,
  error,
  className,
  start,
  end,
  id: idProp,
  'aria-describedby': describedByProp,
  ...input
}: TextFieldProps) {
  const autoId = React.useId();
  const id = idProp ?? autoId;
  const messageId = `${id}-message`;
  const describedBy = cn((error || hint) && messageId, describedByProp) || undefined;
  const control = {
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy,
    ...input,
  } as const;
  return (
    <Field className={className} data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {start || end ? (
        <InputGroup>
          {start ? <InputGroupAddon align="inline-start">{start}</InputGroupAddon> : null}
          <InputGroupInput {...control} />
          {end ? <InputGroupAddon align="inline-end">{end}</InputGroupAddon> : null}
        </InputGroup>
      ) : (
        <Input {...control} />
      )}
      {error ? (
        <FieldError id={messageId}>{error}</FieldError>
      ) : hint ? (
        <FieldDescription id={messageId}>{hint}</FieldDescription>
      ) : null}
    </Field>
  );
}
