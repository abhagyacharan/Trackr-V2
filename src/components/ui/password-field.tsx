'use client';

import * as React from 'react';
import { InputGroupButton } from './input-group';
import { TextField, type TextFieldProps } from './text-field';

export type PasswordFieldProps = Omit<TextFieldProps, 'type' | 'start' | 'end'>;

/** A password input with Show/Hide inside the well (shadcn `input-group`). */
export function PasswordField(props: PasswordFieldProps) {
  const [shown, setShown] = React.useState(false);
  return (
    <TextField
      autoComplete="current-password"
      {...props}
      type={shown ? 'text' : 'password'}
      end={
        <InputGroupButton
          aria-pressed={shown}
          aria-label={shown ? 'Hide password' : 'Show password'}
          onClick={() => setShown((s) => !s)}
        >
          {shown ? 'Hide' : 'Show'}
        </InputGroupButton>
      }
    />
  );
}
