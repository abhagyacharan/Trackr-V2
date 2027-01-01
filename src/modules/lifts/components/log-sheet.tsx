'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence } from 'motion/react';
import { RefreshCw, TriangleAlert } from '@/components/icons';
import { Alert, AlertContent } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FieldError } from '@/components/ui/field';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { Toaster, toast } from '@/components/ui/sonner';
import { useIsDesktop } from '@/components/use-media-query';
import { cn } from '@/lib/cn';
import { haptic } from '@/lib/haptics';
import { catalogExercise, type ExerciseKind } from '@/modules/exercises/catalog';
import { useToday } from '@/modules/offline/use-today';
import { existingExerciseFor } from '@/modules/offline/view';
import { ChevronDown, Trash } from '@/modules/today/components/icons';
import { SheetHeader } from '@/modules/today/components/sheet-header';
import { MIN_DATE } from '@/modules/today/dates';
import { formatDay } from '@/modules/today/format-date';
import { setText } from '@/modules/today/summary';
import type { ExerciseDto, SetDto, TodayBootstrap } from '@/modules/today/types';
import { badgeSetId } from '../pr';
import { gToDisplay } from '../units';
import { Dial } from './dial';
import {
  MAX_REPS,
  MIN_REPS,
  checkSet,
  maxWeight,
  prefill,
  unitLabel,
  weightStep,
  type SetErrors,
} from './log-form';
import { SetChip } from './set-chip';

/** Which exercise the sheet logs: the user's own, or a catalogue entry not adopted yet. */
export type LogTarget = {
  exerciseId?: string;
  catalogKey?: string;
  /** Name and kind to show until Today's data lists the exercise (one just created in 1e). */
  fallback?: { name: string; kind: ExerciseKind; perDumbbell: boolean };
};

/** The user's exercise the target points at, if the bootstrap has it. */
export function resolveExercise(
  data: Pick<TodayBootstrap, 'exercises'> | null,
  target: LogTarget,
): ExerciseDto | undefined {
  if (!data) return undefined;
  if (target.exerciseId) return data.exercises.find((e) => e.id === target.exerciseId);
  if (target.catalogKey) {
    return (
      data.exercises.find((e) => e.catalogKey === target.catalogKey) ??
      existingExerciseFor(data, target.catalogKey)
    );
  }
  return undefined;
}

const ERR_ID = 'log-sheet-error';
/**
 * On desktop the sheet is a modal dialog: the page's toaster sits outside it (hidden from
 * screen readers, and a click there closes the dialog), so the sheet's Undo toasts go to a
 * toaster of its own, portalled from inside the dialog's React tree.
 */
const SHEET_TOASTER = 'log-sheet';

/**
 * 1b Log sheet: weight and reps (or reps and added weight), the date chip, Log set, and the
 * date's sets of this exercise. Each Log set saves one set through the offline client
 * (logSet) and keeps the sheet open with the same numbers for the next one. A PR set turns
 * red at once from the client's preview; the server's answer replaces it on sync. Tap a set
 * to edit it; swipe it left (or Delete while editing) to delete it, with Undo.
 * Desktop: Enter logs, Esc closes.
 *
 * `mode="day"` is 2c, the day entry sheet (spec m2 Q3, opened from a 2b history day): the date
 * is locked to `date`, the title says it ("Bench press · Mon 8 Dec") and the date chip is gone;
 * edit, delete with Undo and Log set work as in 1b, and Done closes.
 */
export function LogSheet({
  open,
  onOpenChange,
  target,
  today,
  mode = 'today',
  date: dayDate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: LogTarget;
  /** Today in the profile's time zone (YYYY-MM-DD). */
  today: string;
  /** 'today': 1b with the date chip (starts on today). 'day': 2c, locked to `date`. */
  mode?: 'today' | 'day';
  /** The day 2c edits (YYYY-MM-DD); mode 'day' only. */
  date?: string;
}) {
  const dayMode = mode === 'day' && !!dayDate;
  const [chosen, setDate] = React.useState(today);
  // Left open past midnight: a sheet that was on today moves to the new today.
  const [lastToday, setLastToday] = React.useState(today);
  if (lastToday !== today) {
    setLastToday(today);
    if (chosen === lastToday) setDate(today);
  }
  const date = dayMode ? dayDate : chosen;
  const day = useToday(date);
  const data = day.data;
  const units = data?.profile.units ?? 'kg';
  const desktop = useIsDesktop();

  const ex = resolveExercise(data, target);
  const cat = target.catalogKey ? catalogExercise(target.catalogKey) : undefined;
  const info = ex ??
    cat ??
    target.fallback ?? { name: 'Exercise', kind: 'weights' as const, perDumbbell: false };
  const exerciseId = ex?.id ?? target.exerciseId ?? null;
  const sets: SetDto[] = React.useMemo(
    () => (data && exerciseId ? data.todaySets.filter((s) => s.exerciseId === exerciseId) : []),
    [data, exerciseId],
  );
  const badgeId = badgeSetId(sets);
  const bodyweight = info.kind === 'bodyweight';
  const firstLog = !ex?.lastSession;

  const [values, setValues] = React.useState(() => prefill(ex ?? null, sets, units));
  // The day's data may arrive after the sheet opens (2c on a past day not cached yet): fill
  // the dials once when it does, unless something was typed meanwhile.
  const [filledFromData, setFilledFromData] = React.useState(() => !!data);
  if (!filledFromData && data) {
    setFilledFromData(true);
    if (values.weight === null || values.weight === 0) {
      if (values.reps === null) setValues(prefill(ex ?? null, sets, units));
    }
  }
  const [errors, setErrors] = React.useState<SetErrors>({});
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const editing = editingId ? sets.find((s) => s.id === editingId) : undefined;

  const setWeight = (weight: number | null) => {
    setValues((v) => ({ ...v, weight }));
    setErrors((e) => ({ ...e, weight: undefined }));
  };
  const setReps = (reps: number | null) => {
    setValues((v) => ({ ...v, reps }));
    setErrors((e) => ({ ...e, reps: undefined }));
  };

  function stopEditing() {
    setEditingId(null);
    setErrors({});
    setValues(
      prefill(
        ex ?? null,
        sets.filter((s) => s.id !== editingId),
        units,
      ),
    );
  }

  function log() {
    const checked = checkSet({ kind: info.kind, weight: values.weight, reps: values.reps, units });
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    setErrors({});
    const base = { weightG: checked.weightG, reps: checked.reps };
    let result;
    if (editing) {
      result = day.logSet({
        ...base,
        id: editing.id,
        exerciseId: editing.exerciseId,
        date: editing.date,
      });
      setEditingId(null);
    } else if (exerciseId) {
      result = day.logSet({ ...base, exerciseId, date });
    } else if (target.catalogKey) {
      result = day.logSet({ ...base, catalogKey: target.catalogKey, date });
    } else return;
    // On an exercise's first day each heavier set moves the PR badge (a warm-up ramp would buzz
    // PR on every step), so the PR buzz waits for a beaten record from the second day on.
    haptic(result.preview.prKind && !result.preview.firstLog ? 'pr' : 'success');
  }

  function remove(set: SetDto) {
    haptic('warning');
    day.deleteSet(set.id);
    if (editingId === set.id) {
      setEditingId(null);
      setErrors({});
    }
    toast(`Set deleted · ${setText(set, info.kind, units)}`, {
      action: { label: 'Undo', onClick: () => day.undoDelete(set.id) },
      toasterId: desktop ? SHEET_TOASTER : undefined,
    });
  }

  function select(set: SetDto) {
    if (editingId === set.id) return stopEditing();
    setEditingId(set.id);
    setErrors({});
    setValues({ weight: gToDisplay(set.weightG, units), reps: set.reps });
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    if ((e.target as HTMLElement).tagName !== 'INPUT') return;
    if ((e.target as HTMLInputElement).type === 'date') return;
    e.preventDefault();
    log();
  }

  const pendingHere = sets.filter((s) => day.pendingIds.has(s.id)).length;
  const failedSet = sets.find((s) => day.failedIds.has(s.id));
  const dayTitle = dayMode ? `${info.name} · ${formatDay(date, 'short', today)}` : info.name;
  const label = editing
    ? `Editing ${setText(editing, info.kind, units)}`
    : `${date === today ? "Today's sets" : `Sets on ${formatDay(date, 'short', today)}`}${
        pendingHere ? ` · ${pendingHere} waiting to sync` : ''
      }`;

  const unit = unitLabel(info, units);
  const max = maxWeight(units);
  const weightDial = (
    <Dial
      key="weight"
      label={bodyweight ? `Added · ${units}` : `Weight · ${unit}`}
      value={values.weight}
      onValueChange={setWeight}
      step={weightStep(units)}
      min={0}
      max={max}
      decimal
      lessLabel={bodyweight ? 'Less added weight' : 'Less weight'}
      moreLabel={bodyweight ? 'More added weight' : 'More weight'}
      error={!!errors.weight}
      errorId={ERR_ID}
      placeholder="0"
      autoFocus={desktop === true && !bodyweight}
    />
  );
  const repsDial = (
    <Dial
      key="reps"
      label="Reps"
      value={values.reps}
      onValueChange={setReps}
      step={1}
      min={MIN_REPS}
      max={MAX_REPS}
      decimal={false}
      lessLabel="Fewer reps"
      moreLabel="More reps"
      error={!!errors.reps}
      errorId={ERR_ID}
      placeholder="0"
      autoFocus={desktop === true && bodyweight}
    />
  );
  const errorText = errors.weight ?? errors.reps;
  const empty = values.reps === null || (!bodyweight && values.weight === null);

  return (
    <ResponsiveSheet open={open} onOpenChange={onOpenChange} title={dayTitle}>
      <div onKeyDown={onKeyDown}>
        <SheetHeader
          title={dayTitle}
          action={editing ? 'Cancel' : 'Done'}
          onAction={editing ? stopEditing : () => onOpenChange(false)}
          keepOnDesktop={!!editing}
        >
          {dayMode ? undefined : (
            <>
              <label
                className={cn(
                  'relative inline-flex min-h-tap cursor-pointer items-center gap-[6px] rounded-full px-3 text-sm font-bold whitespace-nowrap',
                  'has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus',
                  date === today
                    ? 'bg-well text-ink'
                    : 'text-muted shadow-[inset_0_0_0_1.5px_var(--hairline)]',
                )}
              >
                {date === today ? 'Today' : formatDay(date, 'short', today)}
                <ChevronDown size={16} />
                <input
                  type="date"
                  aria-label={`Date: ${date === today ? 'today' : formatDay(date, 'long', today)}. Change`}
                  min={MIN_DATE}
                  max={today}
                  value={date}
                  onChange={(e) => {
                    const next = e.target.value;
                    if (!next || next > today || next < MIN_DATE) return;
                    setDate(next);
                    setEditingId(null);
                    setErrors({});
                  }}
                  onClick={(e) => {
                    try {
                      e.currentTarget.showPicker();
                    } catch {
                      // not supported: the native control opens by itself
                    }
                  }}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              </label>
              {firstLog ? <Badge variant="outline">First log</Badge> : null}
            </>
          )}
        </SheetHeader>

        <div className={cn('mt-4 grid grid-cols-2 gap-[10px]', errorText ? 'mb-2' : 'mb-[18px]')}>
          {bodyweight ? [repsDial, weightDial] : [weightDial, repsDial]}
        </div>
        {errorText ? (
          <FieldError id={ERR_ID} className="mb-[14px]">
            {errorText}
          </FieldError>
        ) : null}

        <p className="mb-[6px] text-xs font-bold text-muted">{label}</p>
        {sets.length ? (
          <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
            <AnimatePresence initial={false} mode="popLayout">
              {sets.map((s) => (
                <SetChip
                  key={s.id}
                  text={setText(s, info.kind, units)}
                  pr={s.id === badgeId}
                  pending={day.pendingIds.has(s.id)}
                  failed={day.failedIds.has(s.id)}
                  editing={s.id === editingId}
                  onSelect={() => select(s)}
                  onSwipeDelete={() => remove(s)}
                />
              ))}
            </AnimatePresence>
          </div>
        ) : (
          <p className="text-sm text-muted">No sets yet.</p>
        )}

        {failedSet ? (
          <Alert tone="warning" className="mt-[14px]">
            <TriangleAlert />
            <AlertContent className="[&_p+p]:mt-[2px] [&_p+p]:font-medium [&_p+p]:text-muted">
              <p>Couldn&apos;t sync {setText(failedSet, info.kind, units)}</p>
              <p>It&apos;s still saved on this phone.</p>
              <div className="mt-2 flex gap-2">
                <Button variant="secondary" size="sm" onClick={day.retry}>
                  <RefreshCw />
                  Retry
                </Button>
                <Button variant="ghost" size="sm" onClick={() => remove(failedSet)}>
                  Delete set
                </Button>
              </div>
            </AlertContent>
          </Alert>
        ) : null}

        {editing ? (
          <div className="mt-[22px] grid grid-cols-[auto_1fr] gap-2">
            <Button variant="danger" size="pill" onClick={() => remove(editing)}>
              <Trash />
              Delete
            </Button>
            <Button size="pill" onClick={log}>
              Save set
            </Button>
          </div>
        ) : (
          <Button size="pill" block className="mt-[22px]" disabled={empty} onClick={log}>
            Log set
          </Button>
        )}
        {desktop
          ? createPortal(
              <div className="pointer-events-auto">
                <Toaster id={SHEET_TOASTER} containerAriaLabel="Log sheet notifications" />
              </div>,
              document.body,
            )
          : null}
        {desktop ? (
          <p className="mt-3 text-center text-xs text-muted">
            {editing ? 'Enter saves' : 'Enter logs a set'} · Esc closes
          </p>
        ) : null}
      </div>
    </ResponsiveSheet>
  );
}
