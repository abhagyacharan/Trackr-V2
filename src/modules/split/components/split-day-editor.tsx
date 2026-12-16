'use client';

import * as React from 'react';
import { Pencil } from 'lucide-react';
import { Plus } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyTitle } from '@/components/ui/empty';
import { ItemGroup } from '@/components/ui/item';
import { toast } from '@/components/ui/sonner';
import { TextField } from '@/components/ui/text-field';
import type { SplitEditorDto } from '@/modules/split/types';
import { AddExerciseSheet } from './add-exercise-sheet';
import { ExerciseRows } from './exercise-rows';
import { customExercises, SaveNote, SplitErrorAlert, TryAgainButton } from './split-days-editor';
import { SubPage } from './sub-page';
import { useSplitEditor } from './use-split-editor';
import { KeepPageOffline } from '@/modules/offline/keep-page-offline';

/** 4c Split day: one day's exercises. Add from the catalogue (or create), remove, reorder, rename. */
export function SplitDayEditor({ initial, dayId }: { initial: SplitEditorDto; dayId: string }) {
  const editor = useSplitEditor(initial);
  const days = editor.data.days;
  const day = days.find((d) => d.id === dayId);
  const [renaming, setRenaming] = React.useState(false);
  const [name, setName] = React.useState('');
  const [nameError, setNameError] = React.useState<string | null>(null);
  const [adding, setAdding] = React.useState(false);

  if (!day) return null;
  const index = days.findIndex((d) => d.id === dayId);

  function remove(exerciseId: string) {
    if (!day) return;
    const before = day.exercises.map((e) => e.id);
    const gone = day.exercises.find((e) => e.id === exerciseId);
    editor.removeExercise(day.id, exerciseId);
    if (!gone) return;
    toast(`Removed ${gone.name} from ${day.name}`, {
      action: {
        label: 'Undo',
        onClick: () => {
          editor.addExercise(day.id, { exerciseId });
          editor.reorderExercises(day.id, before);
        },
      },
    });
  }

  function commitName() {
    const next = name.trim();
    if (!next) {
      setNameError('Name the day, 1 to 30 characters.');
      return;
    }
    setRenaming(false);
    setNameError(null);
    if (day && next !== day.name) editor.renameDay(day.id, next);
  }

  const actions = renaming ? (
    <Button variant="ghost" size="sm" onClick={commitName}>
      Done
    </Button>
  ) : (
    <>
      <SaveNote status={editor.status} />
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Rename ${day.name}`}
        onClick={() => {
          setName(day.name);
          setNameError(null);
          setRenaming(true);
        }}
      >
        <Pencil aria-hidden="true" size={20} />
      </Button>
    </>
  );

  return (
    <>
      <KeepPageOffline />
      <SubPage
        title={day.name}
        backHref="/settings/split"
        backLabel="Split"
        actions={actions}
        foot={
          editor.error ? (
            <TryAgainButton editor={editor} pill />
          ) : (
            <Button pill block onClick={() => setAdding(true)}>
              <Plus aria-hidden="true" />
              Add exercise
            </Button>
          )
        }
      >
        {renaming ? (
          <TextField
            label="Day name"
            value={name}
            maxLength={30}
            error={nameError ?? undefined}
            autoFocus
            className="mb-4"
            onChange={(e) => {
              setName(e.target.value);
              setNameError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitName();
              } else if (e.key === 'Escape') {
                setRenaming(false);
              }
            }}
          />
        ) : null}
        {day.exercises.length === 0 ? (
          <Empty variant="dashed">
            <EmptyTitle>{day.name} has no exercises yet</EmptyTitle>
            <EmptyDescription>
              Add the lifts you do on {day.name} days. Today will list them in this order.
            </EmptyDescription>
          </Empty>
        ) : (
          <>
            <p className="mb-2 px-1 text-sm font-bold">
              {day.exercises.length} {day.exercises.length === 1 ? 'exercise' : 'exercises'} · day{' '}
              {index + 1} of {days.length}
            </p>
            <SplitErrorAlert editor={editor} className="mb-3" />
            <ItemGroup>
              <ExerciseRows
                detailed
                dayName={day.name}
                exercises={day.exercises}
                onReorder={(ids) => editor.reorderExercises(day.id, ids)}
                onRemove={remove}
              />
            </ItemGroup>
          </>
        )}
        {day.exercises.length === 0 ? <SplitErrorAlert editor={editor} className="mt-3" /> : null}
        <AddExerciseSheet
          open={adding}
          onOpenChange={setAdding}
          dayName={day.name}
          inDay={day.exercises}
          custom={customExercises(editor.data)}
          onAdd={(input) => editor.addExercise(day.id, input)}
        />
      </SubPage>
    </>
  );
}
