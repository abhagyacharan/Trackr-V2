'use client';

import * as React from 'react';
import { NumberField } from '@base-ui/react/number-field';
import { Plus } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { haptic } from '@/lib/haptics';
import { Minus } from '@/modules/today/components/icons';

const FORMAT = { maximumFractionDigits: 2, useGrouping: false } as const;

/**
 * A dial of the log sheet (the prototypes' .dial): a label, the number as a big input (tap
 * to type, numeric keypad on the phone) and round − / + steppers. Base UI NumberField does
 * the stepping, typing and keyboard; values are in the shown unit (the sheet turns them into
 * grams). Out-of-range typing is kept so the sheet can say what is wrong.
 */
export function Dial({
  label,
  value,
  onValueChange,
  step,
  min,
  max,
  decimal,
  lessLabel,
  moreLabel,
  error,
  errorId,
  placeholder,
  autoFocus,
}: {
  label: string;
  value: number | null;
  onValueChange: (value: number | null) => void;
  step: number;
  min: number;
  max: number;
  decimal: boolean;
  lessLabel: string;
  moreLabel: string;
  error?: boolean;
  errorId?: string;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const id = React.useId();
  return (
    <NumberField.Root
      id={id}
      value={value}
      onValueChange={(v, details) => {
        // a tick for the − / + buttons only, not for typing or the keyboard
        if (details.reason === 'increment-press' || details.reason === 'decrement-press') {
          haptic('tick');
        }
        onValueChange(v);
      }}
      step={step}
      smallStep={decimal ? 0.25 : 1}
      largeStep={step * 4}
      min={min}
      max={max}
      allowOutOfRange
      format={FORMAT}
      locale="en-GB"
      className={cn(
        'min-w-0 rounded-md bg-well px-[10px] pt-[10px] pb-3 text-center',
        // the focus ring goes round the whole dial, as round the search well
        'has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus',
        error && 'shadow-[inset_0_0_0_2px_var(--bad)]',
      )}
    >
      <label htmlFor={id} className="block text-xs font-bold text-muted">
        {label}
      </label>
      <NumberField.Input
        inputMode={decimal ? 'decimal' : 'numeric'}
        enterKeyHint="done"
        placeholder={placeholder}
        autoFocus={autoFocus}
        aria-invalid={error || undefined}
        aria-describedby={error ? errorId : undefined}
        className={cn(
          'mx-auto mt-[2px] mb-2 block w-full rounded-sm bg-transparent p-0 text-center font-display text-num-dial leading-none font-extrabold text-ink tabular-nums outline-none placeholder:text-muted',
          // an empty field in use shows the caret alone, not a caret through the centred 0
          'focus:placeholder:text-transparent',
          error && 'text-bad',
        )}
      />
      <div className="flex justify-center gap-3">
        <NumberField.Decrement
          aria-label={lessLabel}
          render={<Button variant="ghost" size="icon-lg" className="bg-surface" />}
        >
          <Minus />
        </NumberField.Decrement>
        <NumberField.Increment
          aria-label={moreLabel}
          render={<Button variant="ghost" size="icon-lg" className="bg-surface" />}
        >
          <Plus />
        </NumberField.Increment>
      </div>
    </NumberField.Root>
  );
}
