'use client';

import * as React from 'react';
import { Archive, ArrowDown, ArrowUp, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';

/** The row menu (⋯) of 4d: Rename, Move up, Move down, Archive. A sheet on the phone, a popover on desktop. */
export function HabitMenu({
  open,
  onOpenChange,
  anchorRef,
  name,
  canUp,
  canDown,
  onRename,
  onMove,
  onArchive,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  anchorRef: React.RefObject<HTMLElement | null>;
  name: string;
  canUp: boolean;
  canDown: boolean;
  onRename: () => void;
  onMove: (delta: -1 | 1) => void;
  onArchive: () => void;
}) {
  const close = (fn: () => void) => () => {
    onOpenChange(false);
    fn();
  };
  const row = 'w-full justify-start gap-3 px-3';
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      variant="popover"
      anchorRef={anchorRef}
      title={`Options for ${name}`}
      showTitle
    >
      <div className="grid gap-1">
        <Button variant="ghost" className={row} onClick={close(onRename)}>
          <Pencil aria-hidden="true" />
          Rename
        </Button>
        <Button variant="ghost" className={row} disabled={!canUp} onClick={close(() => onMove(-1))}>
          <ArrowUp aria-hidden="true" />
          Move up
        </Button>
        <Button
          variant="ghost"
          className={row}
          disabled={!canDown}
          onClick={close(() => onMove(1))}
        >
          <ArrowDown aria-hidden="true" />
          Move down
        </Button>
        <Button variant="ghost" className={row} onClick={close(onArchive)}>
          <Archive aria-hidden="true" />
          Archive
        </Button>
      </div>
    </ResponsiveSheet>
  );
}
