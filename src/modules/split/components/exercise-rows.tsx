'use client';

import * as React from 'react';
import { GripVertical, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import {
  Sortable,
  SortableContent,
  SortableItem,
  SortableItemHandle,
} from '@/components/ui/sortable';
import type { SplitEditorExerciseDto } from '@/modules/split/types';
import { exerciseSub, MuscleIcon } from './muscle-icon';

/**
 * One day's exercises, in order: a drag handle (touch, mouse, and Space + arrows on the keyboard),
 * the name, and a remove button. `detailed` (4c) adds the muscle icon and the sub line; 0k keeps
 * the compact row. Renders only the rows, so the caller's card or list wraps them.
 */
export function ExerciseRows({
  dayName,
  exercises,
  detailed = false,
  onReorder,
  onRemove,
}: {
  dayName: string;
  exercises: readonly SplitEditorExerciseDto[];
  detailed?: boolean;
  onReorder: (ids: string[]) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <Sortable
      value={[...exercises]}
      getItemValue={(e) => e.id}
      getItemLabel={(e) => e.name}
      accessibility={{ container: typeof document === 'undefined' ? undefined : document.body }}
      onValueChange={(next) => onReorder(next.map((e) => e.id))}
    >
      <SortableContent withoutSlot>
        {exercises.map((e) => (
          <SortableItem
            key={e.id}
            value={e.id}
            asChild
            className="data-dragging:z-[2] data-dragging:scale-[1.02] data-dragging:rounded-md data-dragging:opacity-100 data-dragging:shadow-[var(--shadow-float)]"
          >
            <Item role="listitem" className="min-h-[52px] py-2 pr-4 pl-2">
              <SortableItemHandle aria-label={`Move ${e.name}`} className="w-8">
                <GripVertical aria-hidden="true" size={20} />
              </SortableItemHandle>
              {detailed ? (
                <ItemMedia variant="icon">
                  <MuscleIcon muscle={e.muscle} />
                </ItemMedia>
              ) : null}
              <ItemContent>
                <ItemTitle className={detailed ? undefined : 'font-medium'}>{e.name}</ItemTitle>
                {detailed ? <ItemDescription>{exerciseSub(e)}</ItemDescription> : null}
              </ItemContent>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remove ${e.name} from ${dayName}`}
                onClick={() => onRemove(e.id)}
              >
                <X aria-hidden="true" size={20} />
              </Button>
            </Item>
          </SortableItem>
        ))}
      </SortableContent>
    </Sortable>
  );
}
