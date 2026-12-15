'use client';

import * as React from 'react';
import Link from 'next/link';
import { GripVertical, MoreHorizontal, Moon, Pencil } from 'lucide-react';
import { Plus, RefreshCw, TriangleAlert } from '@/components/icons';
import { Alert, AlertContent, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyTitle } from '@/components/ui/empty';
import { FieldError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from '@/components/ui/item';
import {
  Sortable,
  SortableContent,
  SortableItem,
  SortableItemHandle,
} from '@/components/ui/sortable';
import { cn } from '@/lib/cn';
import type {
  SplitEditorDayDto,
  SplitEditorDto,
  SplitEditorExerciseDto,
} from '@/modules/split/types';
import { AddExerciseSheet } from './add-exercise-sheet';
import { ConfirmDelete, DayMenu } from './day-dialogs';
import { canMove, moveById } from './editor-state';
import { ExerciseRows } from './exercise-rows';
import type { SplitEditor } from './use-split-editor';

export type SplitMode = 'onboarding' | 'settings';

const LIFT =
  'data-dragging:z-[2] data-dragging:scale-[1.02] data-dragging:rounded-md data-dragging:opacity-100 data-dragging:shadow-[var(--shadow-float)]';

/** The failure banner above the list (4b/4c) or above the button (0k): words, and Try again. */
export function SplitErrorAlert({
  editor,
  className,
}: {
  editor: SplitEditor;
  className?: string;
}) {
  if (!editor.error) return null;
  return (
    <Alert tone="warning" className={className}>
      <TriangleAlert aria-hidden="true" />
      <AlertContent>
        <AlertTitle>{editor.error.title}</AlertTitle>
        <AlertDescription>{editor.error.detail}</AlertDescription>
      </AlertContent>
    </Alert>
  );
}

export function TryAgainButton({ editor, pill }: { editor: SplitEditor; pill?: boolean }) {
  return (
    <Button pill={pill} block loading={editor.status === 'saving'} onClick={editor.retry}>
      <RefreshCw aria-hidden="true" />
      Try again
    </Button>
  );
}

/** "Saving…" then "Saved", in place (4b, 4c header). */
export function SaveNote({ status }: { status: SplitEditor['status'] }) {
  return (
    <span role="status" className="min-w-[56px] text-right text-sm text-muted">
      {status === 'saving' ? 'Saving…' : status === 'saved' ? 'Saved' : ''}
    </span>
  );
}

/**
 * The user's own (non-catalogue) exercises for the picker: every one the server listed, plus any
 * custom one still in a day (an archived exercise stays in its days).
 */
export function customExercises(dto: SplitEditorDto): SplitEditorExerciseDto[] {
  const seen = new Map<string, SplitEditorExerciseDto>(dto.custom.map((e) => [e.id, e]));
  for (const d of dto.days) for (const e of d.exercises) if (!e.catalogKey) seen.set(e.id, e);
  return [...seen.values()];
}

/**
 * The days of the rotation: 0k (a card per day with its exercises, `onboarding`) and 4b (one row
 * per day, `settings`, each opening 4c). Reorder by drag handle or the row menu; rename in place;
 * delete with a confirm; Add day and Add rest at the end.
 */
export function SplitDaysEditor({
  editor,
  mode,
  nextUpId = null,
  dayHref,
}: {
  editor: SplitEditor;
  mode: SplitMode;
  nextUpId?: string | null;
  dayHref?: (dayId: string) => string;
}) {
  const days = editor.data.days;
  const [renamingId, setRenamingId] = React.useState<string | null>(null);
  const [menuId, setMenuId] = React.useState<string | null>(null);
  const [confirmId, setConfirmId] = React.useState<string | null>(null);
  const [addForId, setAddForId] = React.useState<string | null>(null);
  const [adding, setAdding] = React.useState(false);
  const anchor = React.useRef<HTMLElement | null>(null);

  const menuDay = days.find((d) => d.id === menuId) ?? null;
  const confirmDay = days.find((d) => d.id === confirmId) ?? null;
  const addDay = days.find((d) => d.id === addForId) ?? null;

  async function add(isRest: boolean) {
    if (adding) return;
    setAdding(true);
    const trainingDays = days.filter((d) => !d.isRest).length;
    const id = await editor.addDay(isRest ? 'Rest' : `Day ${trainingDays + 1}`, isRest);
    setAdding(false);
    if (id && !isRest) setRenamingId(id);
  }

  function openMenu(id: string, el: HTMLElement) {
    anchor.current = el;
    setMenuId(id);
  }

  function askDelete(day: SplitEditorDayDto) {
    // Nothing is lost by deleting an empty day during onboarding: no confirm.
    if (mode === 'onboarding' && day.exercises.length === 0) editor.removeDay(day.id);
    else setConfirmId(day.id);
  }

  const reorder = (next: SplitEditorDayDto[]) => editor.reorderDays(next.map((d) => d.id));

  const addButtons =
    mode === 'onboarding' ? (
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="secondary" disabled={adding} onClick={() => void add(false)}>
          <Plus aria-hidden="true" />
          Add day
        </Button>
        <Button variant="secondary" disabled={adding} onClick={() => void add(true)}>
          <Moon aria-hidden="true" size={20} />
          Add rest
        </Button>
      </div>
    ) : (
      <div className="sticky bottom-[calc(var(--dock)+var(--space-6)+var(--space-3)+env(safe-area-inset-bottom))] z-[var(--z-sticky)] -mx-1 mt-4 grid grid-cols-2 gap-2 bg-background px-1 py-2 lg:static lg:mx-0 lg:px-0">
        <Button variant="secondary" disabled={adding} onClick={() => void add(true)}>
          <Moon aria-hidden="true" size={20} />
          Add rest
        </Button>
        <Button disabled={adding} onClick={() => void add(false)}>
          <Plus aria-hidden="true" />
          Add day
        </Button>
      </div>
    );

  if (days.length === 0) {
    return (
      <Empty variant="dashed" className={mode === 'onboarding' ? 'mt-6' : undefined}>
        <EmptyTitle>No days yet</EmptyTitle>
        <EmptyDescription>
          {mode === 'onboarding'
            ? 'Start with one, like Push or Full body A. Add Rest wherever you take one.'
            : 'Add the days you train, in order: Push, Pull, Legs. Put a Rest wherever you take one.'}
        </EmptyDescription>
        <EmptyContent>
          <Button
            variant={mode === 'onboarding' ? 'secondary' : 'primary'}
            size="sm"
            disabled={adding}
            onClick={() => void add(false)}
          >
            <Plus aria-hidden="true" />
            Add your first day
          </Button>
        </EmptyContent>
      </Empty>
    );
  }

  const count = `${days.length} ${days.length === 1 ? 'day' : 'days'} in the rotation`;
  const next = days.find((d) => d.id === nextUpId);

  return (
    <>
      <p className={cn('px-1 text-sm font-bold', mode === 'onboarding' ? 'mt-6 mb-3' : 'mb-2')}>
        {count}
        {mode === 'settings' && next ? ` · next up: ${next.name}` : ''}
      </p>

      <Sortable
        value={days}
        getItemValue={(d) => d.id}
        getItemLabel={(d) => d.name}
        accessibility={{ container: typeof document === 'undefined' ? undefined : document.body }}
        onValueChange={reorder}
      >
        <SortableContent asChild>
          {mode === 'settings' ? (
            <ItemGroup className="mt-0">
              {days.map((d, i) => (
                <SortableItem key={d.id} value={d.id} asChild className={LIFT}>
                  <Item role="listitem" className="min-h-[56px] py-2 pr-4 pl-2">
                    <SortableItemHandle aria-label={`Move ${d.name}`} className="w-8">
                      <GripVertical aria-hidden="true" size={20} />
                    </SortableItemHandle>
                    {renamingId === d.id ? (
                      <RenameField
                        number={i + 1}
                        day={d}
                        onDone={(name) => {
                          setRenamingId(null);
                          if (name !== d.name) editor.renameDay(d.id, name);
                        }}
                        onCancel={() => setRenamingId(null)}
                      />
                    ) : (
                      <>
                        {d.isRest ? (
                          <>
                            <ItemMedia variant="icon">
                              <Moon aria-hidden="true" size={20} />
                            </ItemMedia>
                            <ItemContent>
                              <ItemTitle>Rest</ItemTitle>
                              <ItemDescription>Day {i + 1}</ItemDescription>
                            </ItemContent>
                          </>
                        ) : (
                          <Link
                            href={dayHref?.(d.id) ?? '#'}
                            className="flex min-h-[56px] min-w-0 flex-1 items-center gap-3 self-stretch text-ink no-underline"
                          >
                            <ItemMedia
                              variant="icon"
                              className="font-display text-lg font-extrabold text-ink"
                            >
                              {i + 1}
                            </ItemMedia>
                            <span className="min-w-0 flex-1">
                              <span className="block leading-[1.25] font-bold [overflow-wrap:anywhere]">
                                {d.name}
                                {d.id === nextUpId ? (
                                  <Badge className="ml-[6px] min-h-[22px] px-2 align-[1px] text-xs">
                                    Next up
                                  </Badge>
                                ) : null}
                              </span>
                              <span className="mt-[2px] block text-sm text-muted">
                                {d.exercises.length}{' '}
                                {d.exercises.length === 1 ? 'exercise' : 'exercises'}
                              </span>
                            </span>
                          </Link>
                        )}
                        <ItemActions>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Options for ${d.name}`}
                            onClick={(e) => openMenu(d.id, e.currentTarget)}
                          >
                            <MoreHorizontal aria-hidden="true" size={20} />
                          </Button>
                        </ItemActions>
                      </>
                    )}
                  </Item>
                </SortableItem>
              ))}
            </ItemGroup>
          ) : (
            <div className="grid gap-3">
              {days.map((d, i) => (
                <SortableItem key={d.id} value={d.id} asChild className={LIFT}>
                  <ItemGroup>
                    <Item role="listitem" className="min-h-[56px] py-2 pr-4 pl-2">
                      <SortableItemHandle aria-label={`Move ${d.name}`} className="w-8">
                        <GripVertical aria-hidden="true" size={20} />
                      </SortableItemHandle>
                      {renamingId === d.id ? (
                        <RenameField
                          number={i + 1}
                          day={d}
                          onDone={(name) => {
                            setRenamingId(null);
                            if (name !== d.name) editor.renameDay(d.id, name);
                          }}
                          onCancel={() => setRenamingId(null)}
                        />
                      ) : (
                        <>
                          <ItemMedia
                            variant="icon"
                            className={
                              d.isRest ? undefined : 'font-display text-lg font-extrabold text-ink'
                            }
                          >
                            {d.isRest ? <Moon aria-hidden="true" size={20} /> : i + 1}
                          </ItemMedia>
                          <ItemContent>
                            <ItemTitle>{d.isRest ? 'Rest' : d.name}</ItemTitle>
                            <ItemDescription>
                              {d.isRest
                                ? `Day ${i + 1}`
                                : `${d.exercises.length} ${d.exercises.length === 1 ? 'exercise' : 'exercises'}`}
                            </ItemDescription>
                          </ItemContent>
                          <ItemActions>
                            {d.isRest ? null : (
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Rename ${d.name}`}
                                onClick={() => setRenamingId(d.id)}
                              >
                                <Pencil aria-hidden="true" size={20} />
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Options for ${d.name}`}
                              onClick={(e) => openMenu(d.id, e.currentTarget)}
                            >
                              <MoreHorizontal aria-hidden="true" size={20} />
                            </Button>
                          </ItemActions>
                        </>
                      )}
                    </Item>
                    {d.isRest ? null : (
                      <>
                        <ExerciseRows
                          dayName={d.name}
                          exercises={d.exercises}
                          onReorder={(ids) => editor.reorderExercises(d.id, ids)}
                          onRemove={(id) => editor.removeExercise(d.id, id)}
                        />
                        <div role="listitem">
                          <Button
                            variant="ghost"
                            className="min-h-[52px] w-full justify-start gap-3 rounded-none pl-[calc(var(--space-2)+var(--tap)/2-10px)] text-accent-ink"
                            onClick={() => setAddForId(d.id)}
                          >
                            <Plus aria-hidden="true" />
                            Add exercise
                          </Button>
                        </div>
                      </>
                    )}
                  </ItemGroup>
                </SortableItem>
              ))}
            </div>
          )}
        </SortableContent>
      </Sortable>

      {addButtons}

      {menuDay ? (
        <DayMenu
          open
          onOpenChange={(o) => !o && setMenuId(null)}
          anchorRef={anchor}
          name={menuDay.name}
          isRest={menuDay.isRest}
          canUp={canMove(days, menuDay.id, -1)}
          canDown={canMove(days, menuDay.id, 1)}
          onRename={() => setRenamingId(menuDay.id)}
          onMove={(delta) => reorder(moveById(days, menuDay.id, delta))}
          onDelete={() => askDelete(menuDay)}
        />
      ) : null}

      {confirmDay ? (
        <ConfirmDelete
          open
          onOpenChange={(o) => !o && setConfirmId(null)}
          title={`Delete ${confirmDay.name}?`}
          description={
            mode === 'settings'
              ? confirmDay.isRest
                ? 'It leaves the rotation.'
                : `It leaves the rotation. Every set you logged on ${confirmDay.name} days is kept in Progress.`
              : 'It leaves the rotation, with its exercises.'
          }
          confirmLabel={confirmDay.isRest ? 'Delete rest day' : 'Delete day'}
          onConfirm={() => editor.removeDay(confirmDay.id)}
        />
      ) : null}

      {addDay ? (
        <AddExerciseSheet
          open
          onOpenChange={(o) => !o && setAddForId(null)}
          dayName={addDay.name}
          inDay={addDay.exercises}
          custom={customExercises(editor.data)}
          onAdd={(input) => editor.addExercise(addDay.id, input)}
        />
      ) : null}
    </>
  );
}

/** A day's name as a field, in place, with Done (Enter) and Cancel (Esc). */
export function RenameField({
  number,
  day,
  onDone,
  onCancel,
}: {
  number: number;
  day: SplitEditorDayDto;
  onDone: (name: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = React.useState(day.name);
  const [error, setError] = React.useState(false);
  const ref = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  function commit() {
    const name = value.trim();
    if (!name) {
      setError(true);
      return;
    }
    onDone(name);
  }
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1 py-2">
      <div className="flex items-center gap-2">
        <span className="grid size-[36px] shrink-0 place-items-center rounded-sm bg-well font-display text-lg font-extrabold">
          {number}
        </span>
        <Input
          ref={ref}
          value={value}
          maxLength={30}
          aria-label="Day name"
          aria-invalid={error || undefined}
          className="h-[44px] flex-1"
          onChange={(e) => {
            setValue(e.target.value);
            setError(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              onCancel();
            }
          }}
        />
        <Button variant="ghost" size="sm" onClick={commit}>
          Done
        </Button>
      </div>
      {error ? <FieldError>Name the day, 1 to 30 characters.</FieldError> : null}
    </div>
  );
}
