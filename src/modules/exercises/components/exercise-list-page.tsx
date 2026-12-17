'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Archive, ChevronDown, ChevronUp, Search } from 'lucide-react';
import { ChevronRight, Plus, X } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyTitle } from '@/components/ui/empty';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from '@/components/ui/item';
import { OfflineNote } from '@/components/ui/offline-note';
import { toast } from '@/components/ui/sonner';
import { FOCUS } from '@/components/ui/styles';
import { cn } from '@/lib/cn';
import { useOnline } from '@/lib/use-online';
import type { ExerciseListItem } from '@/modules/progress/types';
import { SubPage } from '@/modules/split/components/sub-page';
import { setExerciseArchived } from '../actions';
import { ExerciseFormSheet, type ExerciseFormValues } from './exercise-form-sheet';
import { exerciseSubline, matchesSearch } from './exercise-list-rows';
import { MuscleIcon } from './muscle-icon';
import { KeepPageOffline } from '@/modules/offline/keep-page-offline';

const EMPTY_FORM: ExerciseFormValues = {
  name: '',
  kind: 'weights',
  perDumbbell: false,
  muscle: null,
  subgroup: null,
};

/**
 * 4e Exercises: the user's exercises A–Z (type icon, days logged, last logged), search that
 * filters in place, archived ones collapsed. Tap opens 1e to edit; New exercise opens 1e to
 * create. The list is the server's (props); after a save the page is refreshed. Editing needs
 * a connection (server actions).
 */
export function ExerciseListPage({
  exercises,
  today,
}: {
  exercises: ExerciseListItem[];
  /** Today in the profile's time zone (YYYY-MM-DD), from the server. */
  today: string;
}) {
  const router = useRouter();
  const online = useOnline();
  const [query, setQuery] = React.useState('');
  const [showArchived, setShowArchived] = React.useState(false);
  const [form, setForm] = React.useState<{ key: number; initial: ExerciseFormValues } | null>(null);
  const opens = React.useRef(0);

  const open = (initial: ExerciseFormValues) => setForm({ key: ++opens.current, initial });

  const activeAll = exercises.filter((e) => !e.archived);
  const archivedAll = exercises.filter((e) => e.archived);
  const searching = query.trim().length > 0;
  const active = activeAll.filter((e) => matchesSearch(e.name, query));
  const archived = archivedAll.filter((e) => matchesSearch(e.name, query));
  const nothing = exercises.length === 0;
  const noMatch = searching && active.length === 0 && archived.length === 0;
  // Searching opens the archived ones that match, so a match is never hidden.
  const archivedOpen = showArchived || (searching && archived.length > 0);

  async function restore(e: ExerciseListItem) {
    try {
      const res = await setExerciseArchived({ id: e.id, archived: false });
      if (!res.ok)
        return void toast.error(`Couldn't bring ${e.name} back`, { description: res.error });
      router.refresh();
    } catch {
      toast.error(`Couldn't bring ${e.name} back`, {
        description: 'Check your connection, then try again.',
      });
    }
  }

  const row = (e: ExerciseListItem) => (
    <div role="listitem" key={e.id}>
      <Item asChild size="row">
        <button
          type="button"
          disabled={!online}
          onClick={() =>
            open({
              id: e.id,
              name: e.name,
              kind: e.kind,
              perDumbbell: e.perDumbbell,
              muscle: e.muscle,
              subgroup: e.subgroup,
            })
          }
          className="disabled:opacity-60"
        >
          <ItemMedia variant="icon">
            <MuscleIcon muscle={e.muscle} />
          </ItemMedia>
          <ItemContent>
            <ItemTitle>{e.name}</ItemTitle>
            <ItemDescription>{exerciseSubline(e, today)}</ItemDescription>
          </ItemContent>
          <ChevronRight aria-hidden="true" className="shrink-0 text-muted" />
        </button>
      </Item>
    </div>
  );

  return (
    <>
      <KeepPageOffline />
      <SubPage
        title="Exercises"
        foot={
          <Button pill block disabled={!online} onClick={() => open(EMPTY_FORM)}>
            <Plus aria-hidden="true" />
            New exercise
          </Button>
        }
      >
        {online ? null : (
          <OfflineNote className="mb-3">
            Exercises can be changed when you are back online. Logging on Today still works.
          </OfflineNote>
        )}

        {nothing ? (
          <Empty variant="dashed">
            <EmptyTitle>No exercises yet</EmptyTitle>
            <EmptyDescription>
              Exercises you log or add to your split show up here. The built-in library is in Log an
              exercise (+).
            </EmptyDescription>
          </Empty>
        ) : (
          <>
            <InputGroup className="mb-3">
              <InputGroupAddon>
                <Search aria-hidden="true" size={20} />
              </InputGroupAddon>
              <InputGroupInput
                type="search"
                aria-label="Search exercises"
                placeholder="Search your exercises"
                autoComplete="off"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query ? (
                <InputGroupAddon align="inline-end">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Clear search"
                    onClick={() => setQuery('')}
                  >
                    <X />
                  </Button>
                </InputGroupAddon>
              ) : null}
            </InputGroup>

            {noMatch ? (
              <Empty>
                <EmptyTitle>No exercise called &quot;{query.trim()}&quot;</EmptyTitle>
                <EmptyDescription>Check the spelling, or create it.</EmptyDescription>
                <EmptyContent>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!online}
                    onClick={() => open({ ...EMPTY_FORM, name: query.trim() })}
                  >
                    <Plus aria-hidden="true" />
                    Create &quot;{query.trim()}&quot;
                  </Button>
                </EmptyContent>
              </Empty>
            ) : (
              <>
                {active.length > 0 ? <ItemGroup>{active.map(row)}</ItemGroup> : null}
                {archived.length > 0 ? (
                  <div className={active.length > 0 ? 'mt-3' : undefined}>
                    <button
                      type="button"
                      aria-expanded={archivedOpen}
                      aria-controls="archived-exercises"
                      onClick={() => setShowArchived((v) => !v)}
                      className={cn(
                        'flex min-h-[56px] w-full items-center gap-3 rounded-md bg-surface px-4 text-left text-base text-muted',
                        FOCUS,
                      )}
                    >
                      <Archive aria-hidden="true" size={20} />
                      <span className="flex-1">
                        {archivedOpen ? 'Hide archived' : 'Show archived'} ({archived.length})
                      </span>
                      {archivedOpen ? (
                        <ChevronUp aria-hidden="true" size={20} />
                      ) : (
                        <ChevronDown aria-hidden="true" size={20} />
                      )}
                    </button>
                    {archivedOpen ? (
                      <ItemGroup id="archived-exercises" className="mt-[2px]">
                        {archived.map((e) => (
                          <div role="listitem" key={e.id}>
                            <Item size="row">
                              <ItemMedia variant="icon">
                                <MuscleIcon muscle={e.muscle} />
                              </ItemMedia>
                              <ItemContent>
                                <ItemTitle className="text-muted">{e.name}</ItemTitle>
                                <ItemDescription>{exerciseSubline(e, today)}</ItemDescription>
                              </ItemContent>
                              <ItemActions>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  aria-label={`Restore ${e.name}`}
                                  disabled={!online}
                                  onClick={() => void restore(e)}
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
              </>
            )}
          </>
        )}

        {form ? (
          <ExerciseFormSheet
            key={form.key}
            open
            onOpenChange={(o) => !o && setForm(null)}
            initial={form.initial}
            ownNames={activeAll.map((e) => e.name)}
            onSaved={() => {
              setForm(null);
              router.refresh();
            }}
          />
        ) : null}
      </SubPage>
    </>
  );
}
