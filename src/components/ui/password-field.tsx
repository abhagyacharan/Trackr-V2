'use client';

import * as React from 'react';
import { Field, type FieldProps } from './field';
import { Button } from './button';

export type PasswordFieldProps = Omit<FieldProps, 'type' | 'adornment'>;

export function PasswordField(props: PasswordFieldProps) {
  const [shown, setShown] = React.useState(false);
  return (
    <Field
      autoComplete="current-password"
      {...props}
      type={shown ? 'text' : 'password'}
      adornment={
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={shown}
          aria-label={shown ? 'Hide password' : 'Show password'}
          onClick={() => setShown((s) => !s)}
          className="absolute top-1 right-1 h-tap min-h-tap px-3"
        >
          {shown ? 'Hide' : 'Show'}
        </Button>
      }
    />
  );
}
