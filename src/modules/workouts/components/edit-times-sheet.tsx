'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { FieldError } from '@/components/ui/field';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { TextField } from '@/components/ui/text-field';
import { clockTime } from '@/modules/activity/components/format';
import { SheetHeader } from '@/modules/today/components/sheet-header';
import { formatDay } from '@/modules/today/format-date';
import type { WorkoutDto } from '../types';
import { editedTimes, finishDay } from './summary-times';

/**
 * 3d "Edit times": when it started and finished, in the profile's time zone. An activity may end
 * after midnight (summary-times.ts says how the day is worked out); the line under the title then
 * names both days. Mounted anew for each opening, so it starts from the saved times.
 */
export function EditTimesSheet({
  open,
  onOpenChange,
  workout: w,
  today,
  timeZone,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workout: WorkoutDto & { endedAt: string };
  today: string;
  timeZone: string;
  /** False: nothing was changed. */
  onSave: (startedAt: string, endedAt: string) => Promise<boolean>;
}) {
  const [start, setStart] = React.useState(() => clockTime(w.startedAt, timeZone));
  const [end, setEnd] = React.useState(() => clockTime(w.endedAt, timeZone));
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const errorId = React.useId();
  const endsOn = finishDay(w, timeZone);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = editedTimes(w, { start, end }, timeZone, Date.now());
    if (!next.ok) return setError(next.error);
    if (!next.changed) return onOpenChange(false);
    setSaving(true);
    const saved = await onSave(next.times.startedAt, next.times.endedAt).catch(() => false);
    setSaving(false);
    if (saved) onOpenChange(false);
    else setError("Couldn't save these times. Try again.");
  };

  const field = (label: string, value: string, set: (v: string) => void, invalid: boolean) => (
    <TextField
      label={label}
      type="time"
      value={value}
      aria-invalid={invalid || undefined}
      aria-describedby={invalid ? errorId : undefined}
      onChange={(e) => {
        set(e.target.value);
        setError(null);
      }}
    />
  );

  return (
    <ResponsiveSheet open={open} onOpenChange={onOpenChange} title="Edit times">
      <form onSubmit={(e) => void save(e)} noValidate>
        <SheetHeader title="Edit times" action="Cancel" onAction={() => onOpenChange(false)}>
          <p>
            {formatDay(w.date, 'long', today)}
            {endsOn ? ` to ${formatDay(endsOn, 'long', today)}` : ''}
          </p>
        </SheetHeader>
        <div className="mt-4 mb-5 grid grid-cols-2 gap-3">
          {field('Started', start, setStart, error !== null && !start)}
          {field('Finished', end, setEnd, error !== null && (!!start || !end))}
        </div>
        {error ? (
          <FieldError id={errorId} role="alert" className="-mt-2 mb-5">
            {error}
          </FieldError>
        ) : null}
        <Button type="submit" block loading={saving}>
          Save times
        </Button>
      </form>
    </ResponsiveSheet>
  );
}
