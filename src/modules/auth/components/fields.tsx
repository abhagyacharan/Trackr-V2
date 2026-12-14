'use client';

import * as React from 'react';
import { Check } from '@/components/icons';
import { TextField } from '@/components/ui/text-field';
import { PasswordField } from '@/components/ui/password-field';
import { cn } from '@/lib/cn';
import { emailError, passwordError, passwordGood, PASSWORD_MIN } from '../schemas';

type Common = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** Set once the field was left or the form was submitted: only then errors show. */
  touched?: boolean;
  onBlur?: () => void;
  disabled?: boolean;
  /** An error from the server that belongs under this field. */
  serverError?: string | null;
  autoFocus?: boolean;
};

export function EmailField({
  label = 'Email',
  checkFormat = true,
  touched,
  serverError,
  onChange,
  ...rest
}: Common & { label?: string; checkFormat?: boolean }) {
  const error = serverError ?? (touched && checkFormat ? emailError(rest.value) : null);
  return (
    <TextField
      label={label}
      type="email"
      autoComplete="email"
      inputMode="email"
      autoCapitalize="none"
      spellCheck={false}
      placeholder="you@example.com"
      id={rest.id}
      value={rest.value}
      disabled={rest.disabled}
      onBlur={rest.onBlur}
      autoFocus={rest.autoFocus}
      onChange={(e) => onChange(e.target.value)}
      error={error ?? undefined}
    />
  );
}

/**
 * A password the person is choosing (0b, 0f): "At least 10 characters." under the field, a
 * green "12 characters. Good." when it is long enough, and words under it when it is not.
 */
export function NewPasswordField({
  label = 'Password',
  touched,
  serverError,
  onChange,
  ...rest
}: Common & { label?: string }) {
  const good = passwordGood(rest.value);
  const error = serverError ?? (touched ? passwordError(rest.value) : null);
  const hintId = `${rest.id}-hint`;
  return (
    <div className="grid gap-2">
      <PasswordField
        label={label}
        autoComplete="new-password"
        id={rest.id}
        value={rest.value}
        disabled={rest.disabled}
        onBlur={rest.onBlur}
        autoFocus={rest.autoFocus}
        onChange={(e) => onChange(e.target.value)}
        error={error ?? undefined}
        aria-describedby={error ? undefined : hintId}
      />
      {error ? null : (
        <p
          id={hintId}
          className={cn('flex items-start gap-1 text-sm', good ? 'text-good' : 'text-muted')}
        >
          {good ? <Check size={18} className="mt-px shrink-0" /> : null}
          {good ?? `At least ${PASSWORD_MIN} characters.`}
        </p>
      )}
    </div>
  );
}
