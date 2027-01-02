'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Clock, Ellipsis, Pencil, Trash } from './running-icons';

export type ActivitySheet = 'rename' | 'edit' | 'delete';

/**
 * More on an activity (3c, 3d): Rename, Edit times (only once it is finished) and Delete activity.
 * The sheet opens once the menu has given the focus back.
 */
export function ActivityMenu({
  onPick,
  times = false,
  disabled = false,
}: {
  onPick: (sheet: ActivitySheet) => void;
  /** Offer Edit times. */
  times?: boolean;
  disabled?: boolean;
}) {
  const picked = React.useRef<ActivitySheet | null>(null);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="More" disabled={disabled}>
          <Ellipsis />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        onCloseAutoFocus={() => {
          if (picked.current) onPick(picked.current);
          picked.current = null;
        }}
      >
        <DropdownMenuItem onSelect={() => (picked.current = 'rename')}>
          <Pencil className="text-muted" />
          Rename
        </DropdownMenuItem>
        {times ? (
          <DropdownMenuItem onSelect={() => (picked.current = 'edit')}>
            <Clock className="text-muted" />
            Edit times
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem className="text-bad" onSelect={() => (picked.current = 'delete')}>
          <Trash />
          Delete activity
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
