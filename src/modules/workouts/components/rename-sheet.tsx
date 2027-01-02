'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { toast } from '@/components/ui/sonner';
import { TextField } from '@/components/ui/text-field';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useToday } from '@/modules/offline/use-today';
import { useWorkout } from '@/modules/offline/use-workouts';
import { SheetHeader } from '@/modules/today/components/sheet-header';
import { formatDay } from '@/modules/today/format-date';
import { cleanName, nameChoices, renameTo } from '../rename';
import { MAX_NAME } from '../schema';
import { sameTitle, WORKOUT_TITLES } from '../titles';
import type { WorkoutRow } from '../types';

/**
 * Rename (3c and 3d): the split's days and Full body as chips, or the user's own words; other kinds
 * have only the words. The line above Save says what the choice does to next up and to what the
 * session is compared with (rename.ts). Mounted anew for each opening, so it starts from the name
 * it has. Works offline.
 */
export function RenameSheet({
  open,
  onOpenChange,
  workout: w,
  today,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workout: Pick<WorkoutRow, 'id' | 'kind' | 'date' | 'title'>;
  today: string;
}) {
  const { rename, sharesDay } = useWorkout();
  const days = useToday(today).data?.splitDays ?? [];
  const weights = w.kind === 'weights';
  const choices = weights ? nameChoices(days) : [];
  const chipOf = (title: string) => choices.find((n) => sameTitle(n, title)) ?? '';

  const plain = w.title === WORKOUT_TITLES[w.kind];
  // What was picked or typed here; until then what it is called now.
  const [chip, setChip] = React.useState<string | null>(null);
  const [typed, setTyped] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const own = typed ?? (plain || chipOf(w.title) ? '' : w.title);
  const picked = chip ?? chipOf(w.title);
  const name = cleanName(own) || picked;
  const next =
    name || !weights
      ? renameTo({
          kind: w.kind,
          title: w.title,
          date: w.date,
          days,
          sharesDay: sharesDay(w),
          name,
        })
      : null;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!next) return setError('Pick a name or type your own.');
    if (next.title === w.title) return onOpenChange(false);
    setSaving(true);
    const saved = await rename(w.id, next.name, next.splitDayId).catch(() => false);
    setSaving(false);
    if (!saved) return setError("Couldn't save this name. Try again.");
    onOpenChange(false);
    toast(next.toast);
  };

  return (
    <ResponsiveSheet open={open} onOpenChange={onOpenChange} title="Rename">
      <form onSubmit={(e) => void save(e)} noValidate>
        <SheetHeader title="Rename" action="Cancel" onAction={() => onOpenChange(false)}>
          <p>
            {w.title}, {formatDay(w.date, 'long', today)}
          </p>
        </SheetHeader>
        {weights ? (
          <ToggleGroup
            type="single"
            variant="chip"
            role="radiogroup"
            aria-label="Name"
            className="mt-4"
            value={cleanName(own) ? '' : picked}
            onValueChange={(v) => {
              // The chosen one pressed again stays chosen.
              if (typeof v === 'string' && v) setChip(v);
              setTyped('');
              setError(null);
            }}
          >
            {choices.map((n) => (
              <ToggleGroupItem key={n} value={n} className="max-w-full min-w-tap">
                <span className="truncate">{n}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        ) : null}
        <TextField
          className="mt-4"
          label={weights ? 'Or your own name' : 'Name'}
          value={own}
          maxLength={MAX_NAME}
          placeholder={weights ? 'e.g. Back and arms' : WORKOUT_TITLES[w.kind]}
          autoComplete="off"
          enterKeyHint="done"
          error={error ?? undefined}
          onChange={(e) => {
            setTyped(e.target.value);
            setError(null);
          }}
        />
        <p aria-live="polite" data-testid="rename-note" className="mt-3 mb-5 text-sm text-muted">
          {next?.note}
        </p>
        <Button type="submit" block loading={saving}>
          Save name
        </Button>
      </form>
    </ResponsiveSheet>
  );
}
