'use client';

import * as React from 'react';
import { ArrowDown, ArrowUp, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { haptic } from '@/lib/haptics';

/** The row menu (⋯): Rename, Move up, Move down, Delete. A sheet on the phone, a popover on desktop. */
export function DayMenu({
  open,
  onOpenChange,
  anchorRef,
  name,
  isRest,
  canUp,
  canDown,
  onRename,
  onMove,
  onDelete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  anchorRef: React.RefObject<HTMLElement | null>;
  name: string;
  isRest: boolean;
  canUp: boolean;
  canDown: boolean;
  onRename: () => void;
  onMove: (delta: -1 | 1) => void;
  onDelete: () => void;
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
        {isRest ? null : (
          <Button variant="ghost" className={row} onClick={close(onRename)}>
            <Pencil aria-hidden="true" />
            Rename
          </Button>
        )}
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
        <Button variant="ghost" className={`${row} text-bad`} onClick={close(onDelete)}>
          <Trash2 aria-hidden="true" />
          Delete {isRest ? 'rest day' : 'day'}
        </Button>
      </div>
    </ResponsiveSheet>
  );
}

/** "Delete Pull?": a bottom sheet on the phone, a dialog on desktop. */
export function ConfirmDelete({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
}) {
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      showTitle
    >
      <div className="mt-2 flex flex-col gap-2 lg:flex-row-reverse lg:justify-start">
        <Button
          variant="danger"
          pill
          className="lg:min-h-12 lg:rounded-md lg:text-base lg:font-bold"
          onClick={() => {
            haptic('warning');
            onOpenChange(false);
            onConfirm();
          }}
        >
          <Trash2 aria-hidden="true" />
          {confirmLabel}
        </Button>
        <Button
          variant="ghost"
          pill
          className="lg:min-h-12 lg:rounded-md lg:text-base lg:font-bold"
          onClick={() => onOpenChange(false)}
        >
          Cancel
        </Button>
      </div>
    </ResponsiveSheet>
  );
}
