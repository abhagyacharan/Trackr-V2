'use client';

import * as React from 'react';
import { useReducedMotion } from 'motion/react';
import { Archive, ChevronDown, ChevronUp, GripVertical, MoreHorizontal } from 'lucide-react';
import { CircleAlert, Plus } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyTitle } from '@/components/ui/empty';
import { FieldError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from '@/components/ui/item';
import { OfflineNote } from '@/components/ui/offline-note';
import {
  Sortable,
  SortableContent,
  SortableItem,
  SortableItemHandle,
} from '@/components/ui/sortable';
import { TextField } from '@/components/ui/text-field';
import { toast } from '@/components/ui/sonner';
import { FOCUS } from '@/components/ui/styles';
import { cn } from '@/lib/cn';
import { useOnline } from '@/lib/use-online';
import { HabitName, MAX_ACTIVE_HABITS, MAX_HABIT_NAME } from '@/modules/habits/schema';
import type { HabitDto, HabitLists } from '@/modules/progress/types';
import { SubPage } from '@/modules/split/components/sub-page';
import { canMove, moveById } from '@/modules/split/components/editor-state';
import { HabitMenu } from './habit-menu';
import { useHabitsEditor, type EditResult, type HabitsEditor } from './use-habits-editor';
import { KeepPageOffline } from '@/modules/offline/keep-page-offline';

/** The first this many show on Today (1a); the rest are behind "Show all". */
const ON_TODAY = 4;
const SUGGESTIONS = ['Creatine', 'Protein', 'Water', 'Stretch'] as const;
/** The row folds out this long before it leaves the list (DESIGN.md base duration). */
const FOLD_MS = 200;

const LIFT =
  'data-dragging:z-[2] data-dragging:scale-[1.02] data-dragging:rounded-md data-dragging:opacity-100 data-dragging:shadow-[var(--shadow-float)]';

/** The first problem with a habit name, in words (the server's words where it has them). */
function nameProblem(raw: string): string | null {
  const name = raw.trim();
  if (!name) return 'Give the habit a name, 1 to 30 characters.';
  if (!HabitName.safeParse(name).success) return `Keep the name to ${MAX_HABIT_NAME} characters.`;
  return null;
}

/** Seven small squares, oldest first: ticked days in green (decorative; the count is in text). */
function Week({ days }: { days: readonly boolean[] }) {
  return (
    <span aria-hidden="true" className="flex gap-[3px]">
      {days.map((on, i) => (
        <i
          key={i}
          className={cn(
            'size-2 rounded-[2px]',
            on ? 'bg-good' : 'shadow-[inset_0_0_0_1.5px_var(--hairline)]',
          )}
        />
      ))}
    </span>
  );
}

const ticked = (h: HabitDto) => h.last7.filter(Boolean).length;

/**
 * 4d Habits: the active habits in order, each with its last seven days; add, rename, reorder
 * (drag handle, or Move up / Move down in the row menu), archive with Undo; archived ones
 * collapsed at the bottom with Restore. Needs a connection (read-only offline).
 */
export function HabitsSettings({ initial }: { initial: HabitLists }) {
  const editor = useHabitsEditor(initial);
  const online = useOnline();
  const reduce = useReducedMotion();
  const { active, archived } = editor;

  const [adderOpen, setAdderOpen] = React.useState(false);
  const [renamingId, setRenamingId] = React.useState<string | null>(null);
  const [menuId, setMenuId] = React.useState<string | null>(null);
  const [leaving, setLeaving] = React.useState<ReadonlySet<string>>(new Set());
  const [showArchived, setShowArchived] = React.useState(false);
  const anchor = React.useRef<HTMLElement | null>(null);

  const full = active.length >= MAX_ACTIVE_HABITS;
  const menuHabit = active.find((h) => h.id === menuId) ?? null;

  function archive(h: HabitDto) {
    const index = active.findIndex((x) => x.id === h.id);
    setLeaving((s) => new Set(s).add(h.id));
    window.setTimeout(
      () => {
        void editor.archive(h.id).then((res) => {
          setLeaving((s) => {
            const next = new Set(s);
            next.delete(h.id);
            return next;
          });
          if (!res.ok) return;
          toast(`${h.name} archived`, {
            action: { label: 'Undo', onClick: () => void editor.restore(h.id, index) },
          });
        });
      },
      reduce ? 0 : FOLD_MS,
    );
  }

  const lede = full
    ? `${active.length} of ${MAX_ACTIVE_HABITS} active. Archive one to add another.`
    : `${active.length} of ${MAX_ACTIVE_HABITS} active. The first four show on Today.`;

  const adder = (
    <Adder
      editor={editor}
      disabled={!online}
      full={full}
      autoFocus={active.length > 0}
      onDone={() => setAdderOpen(false)}
    />
  );

  return (
    <>
      <KeepPageOffline />
      <SubPage
        title="Habits"
        lede={active.length > 0 ? lede : undefined}
        actions={
          <span role="status" className="min-w-[56px] text-right text-sm text-muted">
            {editor.status === 'saving' ? 'Saving…' : editor.status === 'saved' ? 'Saved' : ''}
          </span>
        }
        foot={
          active.length > 0 && !adderOpen ? (
            <Button pill block disabled={!online || full} onClick={() => setAdderOpen(true)}>
              <Plus aria-hidden="true" />
              Add habit
            </Button>
          ) : null
        }
      >
        {online ? null : (
          <OfflineNote className="mb-3">
            Habits can be changed when you are back online. Ticking them on Today still works.
          </OfflineNote>
        )}

        {active.length === 0 ? (
          <>
            <Empty>
              <EmptyTitle>Pick a few to start</EmptyTitle>
              <EmptyDescription>
                Each one is a tick on Today. Tap to add, or type your own.
              </EmptyDescription>
              <div className="mt-3 flex flex-wrap gap-2">
                {SUGGESTIONS.map((n) => (
                  <Button
                    key={n}
                    variant="secondary"
                    size="sm"
                    className="rounded-full"
                    disabled={!online}
                    onClick={() =>
                      void editor.add(n).then((res) => {
                        if (!res.ok) toast.error(`Couldn't add ${n}`, { description: res.error });
                      })
                    }
                  >
                    <Plus aria-hidden="true" />
                    {n}
                  </Button>
                ))}
              </div>
            </Empty>
            <div className="mt-3">{adder}</div>
          </>
        ) : (
          <>
            <Sortable
              value={active}
              getItemValue={(h) => h.id}
              getItemLabel={(h) => h.name}
              accessibility={{
                container: typeof document === 'undefined' ? undefined : document.body,
              }}
              onValueChange={(next) => void editor.reorder(next.map((h) => h.id))}
            >
              <SortableContent asChild>
                <ItemGroup>
                  {active.map((h, i) => (
                    <SortableItem
                      key={h.id}
                      value={h.id}
                      asChild
                      disabled={leaving.has(h.id)}
                      className={LIFT}
                    >
                      <div
                        role="listitem"
                        data-leaving={leaving.has(h.id) ? '' : undefined}
                        className="grid grid-rows-[1fr] transition-[grid-template-rows,opacity] duration-base ease-out data-leaving:grid-rows-[0fr] data-leaving:opacity-0"
                      >
                        <div className={cn('min-h-0', leaving.has(h.id) && 'overflow-hidden')}>
                          <Item className="min-h-[56px] py-2 pr-2 pl-2">
                            <SortableItemHandle
                              aria-label={`Move ${h.name}`}
                              className="w-8"
                              disabled={!online}
                            >
                              <GripVertical aria-hidden="true" size={20} />
                            </SortableItemHandle>
                            {renamingId === h.id ? (
                              <RenameField
                                habit={h}
                                editor={editor}
                                onDone={() => setRenamingId(null)}
                              />
                            ) : (
                              <>
                                <ItemContent>
                                  <ItemTitle>{h.name}</ItemTitle>
                                  <ItemDescription>
                                    <span className="flex items-center gap-2">
                                      <Week days={h.last7} />
                                      <span>{ticked(h)} of last 7 days</span>
                                    </span>
                                    {i >= ON_TODAY ? (
                                      <span className="block">Behind Show all</span>
                                    ) : null}
                                  </ItemDescription>
                                </ItemContent>
                                <ItemActions>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    aria-label={`Options for ${h.name}`}
                                    disabled={!online}
                                    onClick={(e) => {
                                      anchor.current = e.currentTarget;
                                      setMenuId(h.id);
                                    }}
                                  >
                                    <MoreHorizontal aria-hidden="true" size={20} />
                                  </Button>
                                </ItemActions>
                              </>
                            )}
                          </Item>
                        </div>
                      </div>
                    </SortableItem>
                  ))}
                </ItemGroup>
              </SortableContent>
            </Sortable>

            {adderOpen ? <div className="mt-3">{adder}</div> : null}
          </>
        )}

        {archived.length > 0 ? (
          <div className="mt-3">
            <button
              type="button"
              aria-expanded={showArchived}
              aria-controls="archived-habits"
              onClick={() => setShowArchived((v) => !v)}
              className={cn(
                'flex min-h-[56px] w-full items-center gap-3 rounded-md bg-surface px-4 text-left text-base text-muted',
                FOCUS,
              )}
            >
              <Archive aria-hidden="true" size={20} />
              <span className="flex-1">Archived ({archived.length})</span>
              {showArchived ? (
                <ChevronUp aria-hidden="true" size={20} />
              ) : (
                <ChevronDown aria-hidden="true" size={20} />
              )}
            </button>
            {showArchived ? (
              <ItemGroup id="archived-habits" className="mt-[2px]">
                {archived.map((h) => (
                  <div role="listitem" key={h.id}>
                    <Item className="min-h-[56px] py-2 pr-2 pl-4">
                      <ItemContent>
                        <ItemTitle className="text-muted">{h.name}</ItemTitle>
                        <ItemDescription>Ticks are kept</ItemDescription>
                      </ItemContent>
                      <ItemActions>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Restore ${h.name}`}
                          disabled={!online}
                          onClick={() => void editor.restore(h.id)}
                        >
                          Restore
                        </Button>
                      </ItemActions>
                    </Item>
                  </div>
                ))}
              </ItemGroup>
            ) : null}
          </div>
        ) : null}

        {menuHabit ? (
          <HabitMenu
            open
            onOpenChange={(o) => !o && setMenuId(null)}
            anchorRef={anchor}
            name={menuHabit.name}
            canUp={canMove(active, menuHabit.id, -1)}
            canDown={canMove(active, menuHabit.id, 1)}
            onRename={() => setRenamingId(menuHabit.id)}
            onMove={(delta) =>
              void editor.reorder(moveById(active, menuHabit.id, delta).map((h) => h.id))
            }
            onArchive={() => archive(menuHabit)}
          />
        ) : null}
      </SubPage>
    </>
  );
}

/** The "New habit" field with Add (Enter submits); the problem shows under the field in words. */
function Adder({
  editor,
  disabled,
  full,
  autoFocus,
  onDone,
}: {
  editor: HabitsEditor;
  disabled: boolean;
  full: boolean;
  autoFocus: boolean;
  onDone: () => void;
}) {
  const [value, setValue] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (busy || disabled) return;
    const problem = nameProblem(value);
    if (problem) return setError(problem);
    setBusy(true);
    const res: EditResult = await editor.add(value.trim());
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setValue('');
    setError(null);
    onDone();
  }

  return (
    <form onSubmit={submit} noValidate data-card="" className="rounded-md bg-surface p-4">
      <TextField
        label="New habit"
        value={value}
        placeholder="e.g. Fish oil"
        maxLength={MAX_HABIT_NAME}
        autoFocus={autoFocus}
        autoComplete="off"
        disabled={disabled}
        error={error ?? undefined}
        onChange={(e) => {
          setValue(e.target.value);
          setError(null);
        }}
        end={
          <Button type="submit" size="sm" loading={busy} disabled={disabled || full}>
            {busy ? 'Adding' : 'Add'}
          </Button>
        }
      />
      {full ? (
        <p className="mt-2 flex items-start gap-2 text-sm font-semibold text-bad">
          <CircleAlert aria-hidden="true" size={18} className="mt-[1px] shrink-0" />
          You can have up to {MAX_ACTIVE_HABITS} habits. Archive one to add another.
        </p>
      ) : null}
    </form>
  );
}

/** A habit's name as a field, in place: Done or Enter saves, Esc cancels; problems under it. */
function RenameField({
  habit,
  editor,
  onDone,
}: {
  habit: HabitDto;
  editor: HabitsEditor;
  onDone: () => void;
}) {
  const [value, setValue] = React.useState(habit.name);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const ref = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  async function commit() {
    if (busy) return;
    const problem = nameProblem(value);
    if (problem) return setError(problem);
    const name = value.trim();
    if (name === habit.name) return onDone();
    setBusy(true);
    const res = await editor.rename(habit.id, name);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    onDone();
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1 py-2">
      <div className="flex items-center gap-2">
        <Input
          ref={ref}
          value={value}
          maxLength={MAX_HABIT_NAME}
          aria-label="Habit name"
          aria-invalid={error ? true : undefined}
          className="h-[44px] flex-1"
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void commit();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              onDone();
            }
          }}
        />
        <Button variant="ghost" size="sm" loading={busy} onClick={() => void commit()}>
          Done
        </Button>
      </div>
      {error ? <FieldError>{error}</FieldError> : null}
    </div>
  );
}
