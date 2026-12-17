'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription } from '@/components/ui/field';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { Switch } from '@/components/ui/switch';
import { TextField } from '@/components/ui/text-field';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Archive, Dumbbell, PersonStanding } from '@/modules/today/components/icons';
import { SheetHeader } from '@/modules/today/components/sheet-header';
import {
  createExercise,
  setExerciseArchived,
  updateExercise,
  type ExerciseResult,
} from '../actions';
import {
  MUSCLES,
  SUBGROUPS,
  SUBGROUP_LABEL,
  nameKey,
  type ExerciseKind,
  type Muscle,
  type Subgroup,
} from '../catalog';
import { MUSCLE_LABEL } from './exercise-list';
import { MuscleIcon } from './muscle-icon';
import { CHIP_OUT } from './subgroup-chips';

export type ExerciseFormValues = {
  /** Set when editing one of the user's exercises. */
  id?: string;
  name: string;
  kind: ExerciseKind;
  perDumbbell: boolean;
  muscle: Muscle | null;
  /**
   * A subgroup of `muscle`; null files it under Other. Left out (undefined) when the caller does
   * not know it: the field is hidden and a save keeps the stored one.
   */
  subgroup?: Subgroup | null;
};

const LABEL = 'text-sm font-bold text-ink';

/** The copy for an action's error (name_taken needs the name the user already has). */
export function formError(error: string, takenName: string): { name?: string; form?: string } {
  if (error === 'name_taken') {
    return { name: `You already have ${takenName}. Pick it in Log an exercise instead.` };
  }
  if (error === 'not_found') return { form: 'That exercise is gone. Close this and try again.' };
  return { form: error };
}

/**
 * 1e New / edit exercise: name, weights or bodyweight, muscle group (optional), per dumbbell
 * (weights only). Save on a new one hands the created exercise to `onSaved` (Today opens 1b
 * for it); editing saves and closes, and can archive. Needs a connection (server actions).
 */
export function ExerciseFormSheet({
  open,
  onOpenChange,
  initial,
  ownNames,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: ExerciseFormValues;
  /** The user's exercise names, to say "You already have …" without a round trip. */
  ownNames: readonly string[];
  onSaved: (exercise: ExerciseResult, created: boolean) => void;
}) {
  const edit = !!initial.id;
  const [values, setValues] = React.useState(initial);
  const [nameError, setNameError] = React.useState<string>();
  const [formErr, setFormErr] = React.useState<string>();
  const [busy, setBusy] = React.useState<'save' | 'archive' | null>(null);
  // Save starts disabled on an empty form; once something was typed, an empty name says why.
  const [touched, setTouched] = React.useState(false);

  const set = <K extends keyof ExerciseFormValues>(k: K, v: ExerciseFormValues[K]) =>
    setValues((s) => ({ ...s, [k]: v }));

  async function save(e?: React.FormEvent) {
    e?.preventDefault();
    if (busy) return;
    const name = values.name.trim().replace(/\s+/g, ' ');
    if (!name) return setNameError('Give it a name.');
    if (name.length > 60) return setNameError('Keep the name to 60 characters or fewer.');
    const key = nameKey(name);
    const mine = ownNames.find((n) => nameKey(n) === key);
    if (mine && !(edit && nameKey(initial.name) === key)) {
      return setNameError(formError('name_taken', mine).name);
    }
    setNameError(undefined);
    setFormErr(undefined);
    setBusy('save');
    try {
      const input = {
        name,
        kind: values.kind,
        perDumbbell: values.kind === 'weights' && values.perDumbbell,
        muscle: values.muscle,
        ...(values.subgroup === undefined
          ? {}
          : { subgroup: values.muscle ? values.subgroup : null }),
      };
      const res = edit
        ? await updateExercise({ id: initial.id!, ...input })
        : await createExercise(input);
      if (!res.ok) {
        const f = formError(res.error, name);
        setNameError(f.name);
        setFormErr(f.form);
        return;
      }
      onSaved(res.data, !edit);
    } catch {
      setFormErr("Couldn't save. Check your connection, then try again.");
    } finally {
      setBusy(null);
    }
  }

  async function archive() {
    if (!initial.id || busy) return;
    setBusy('archive');
    try {
      const res = await setExerciseArchived({ id: initial.id, archived: true });
      if (!res.ok) return setFormErr(formError(res.error, initial.name).form);
      onSaved(res.data, false);
    } catch {
      setFormErr("Couldn't save. Check your connection, then try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={edit ? 'Edit exercise' : 'New exercise'}
    >
      <form onSubmit={save} noValidate>
        <SheetHeader
          title={edit ? 'Edit exercise' : 'New exercise'}
          action="Cancel"
          onAction={() => onOpenChange(false)}
        />
        <div className="mt-[18px] grid gap-5">
          <TextField
            label="Name"
            value={values.name}
            onChange={(e) => {
              set('name', e.target.value);
              setTouched(true);
              setNameError(undefined);
            }}
            placeholder="e.g. Hip thrust"
            autoCapitalize="sentences"
            autoComplete="off"
            maxLength={60}
            error={nameError}
          />
          <Field>
            <span id="exercise-type" className={LABEL}>
              Type
            </span>
            <ToggleGroup
              type="single"
              variant="segment"
              block
              aria-labelledby="exercise-type"
              value={values.kind}
              onValueChange={(v: string) => v && set('kind', v as ExerciseKind)}
            >
              <ToggleGroupItem value="weights" className="min-h-12">
                <Dumbbell />
                Weights
              </ToggleGroupItem>
              <ToggleGroupItem value="bodyweight" className="min-h-12">
                <PersonStanding />
                Bodyweight
              </ToggleGroupItem>
            </ToggleGroup>
            <FieldDescription>
              {values.kind === 'bodyweight'
                ? 'Logs reps, plus added weight if you wear a belt or vest.'
                : 'Logs weight × reps.'}
            </FieldDescription>
          </Field>
          <Field>
            <span id="exercise-muscle" className={LABEL}>
              Muscle group <span className="font-semibold text-muted">(optional)</span>
            </span>
            <ToggleGroup
              type="single"
              variant="chip"
              aria-labelledby="exercise-muscle"
              value={values.muscle ?? ''}
              onValueChange={(v: string) =>
                setValues((s) => {
                  const muscle = (v || null) as Muscle | null;
                  // another muscle has other subgroups
                  return {
                    ...s,
                    muscle,
                    subgroup:
                      s.subgroup === undefined
                        ? undefined
                        : muscle === s.muscle
                          ? s.subgroup
                          : null,
                  };
                })
              }
            >
              {MUSCLES.map((m) => (
                <ToggleGroupItem key={m} value={m} className="min-w-tap justify-center">
                  <MuscleIcon muscle={m} size={16} className="-ml-[2px]" />
                  {MUSCLE_LABEL[m]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <FieldDescription>Puts it under that chip in Log an exercise.</FieldDescription>
          </Field>
          {values.muscle && values.subgroup !== undefined ? (
            <Field>
              <span id="exercise-subgroup" className={LABEL}>
                Subgroup <span className="font-semibold text-muted">(optional)</span>
              </span>
              <ToggleGroup
                type="single"
                variant="chip"
                aria-labelledby="exercise-subgroup"
                value={values.subgroup ?? ''}
                onValueChange={(v: string) => set('subgroup', (v || null) as Subgroup | null)}
              >
                {SUBGROUPS[values.muscle].map((g) => (
                  <ToggleGroupItem
                    key={g}
                    value={g}
                    className={`min-w-tap justify-center ${CHIP_OUT}`}
                  >
                    {SUBGROUP_LABEL[g]}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              <FieldDescription>
                {values.subgroup
                  ? `Listed under ${SUBGROUP_LABEL[values.subgroup]} in ${MUSCLE_LABEL[values.muscle]}.`
                  : `Without one it's listed under Other in ${MUSCLE_LABEL[values.muscle]}.`}
              </FieldDescription>
            </Field>
          ) : null}
          {values.kind === 'weights' ? (
            <div className="flex min-h-[56px] items-center justify-between gap-4">
              <label htmlFor="exercise-per-db" className="cursor-pointer">
                <span className="block font-bold">Log per dumbbell</span>
                <span className="block text-sm text-muted">
                  Enter the weight printed on one dumbbell.
                </span>
              </label>
              <Switch
                id="exercise-per-db"
                checked={values.perDumbbell}
                onCheckedChange={(c) => set('perDumbbell', c)}
              />
            </div>
          ) : null}
          {formErr ? (
            <p role="alert" className="text-sm font-semibold text-bad">
              {formErr}
            </p>
          ) : null}
        </div>
        <div className={`mt-6 grid gap-2 ${edit ? 'grid-cols-[auto_1fr]' : ''}`}>
          {edit ? (
            <Button variant="secondary" size="pill" loading={busy === 'archive'} onClick={archive}>
              <Archive />
              Archive
            </Button>
          ) : null}
          <Button
            type="submit"
            size="pill"
            disabled={!touched && !values.name.trim()}
            loading={busy === 'save'}
          >
            {busy === 'save' ? 'Saving' : edit ? 'Save' : 'Save and log'}
          </Button>
        </div>
      </form>
    </ResponsiveSheet>
  );
}
