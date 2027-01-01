'use client';

import { Button } from '@/components/ui/button';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { SheetHeader } from '@/modules/today/components/sheet-header';
import { Trash } from './running-icons';

const TITLE = 'Delete this activity?';

/** "The 6 sets you logged stay in your log." (3c), "Your 19 sets stay in your log." (3d). */
function setsStay(sets: number, running: boolean): string {
  if (sets === 0) return '';
  if (sets === 1) return ` The set you logged stays in your log.`;
  return running
    ? ` The ${sets} sets you logged stay in your log.`
    : ` Your ${sets} sets stay in your log.`;
}

/**
 * "Delete this activity?", the same question on 3c (`running`) and 3d: what goes, that the sets
 * stay, the solid red Delete activity and the way out. A sheet on the phone, a dialog on desktop.
 */
export function DeleteSheet({
  open,
  onOpenChange,
  running = false,
  sets,
  onDelete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  running?: boolean;
  /** Sets logged inside it. */
  sets: number;
  onDelete: () => void;
}) {
  return (
    <ResponsiveSheet open={open} onOpenChange={onOpenChange} title={TITLE}>
      <div>
        <SheetHeader title={TITLE}>
          <p>
            {running ? 'The time goes.' : 'Its time and heart rate go.'}
            {setsStay(sets, running)}
          </p>
        </SheetHeader>
        <div className="mt-5 grid gap-2">
          <Button variant="delete" block onClick={onDelete}>
            <Trash />
            Delete activity
          </Button>
          <Button variant="secondary" block onClick={() => onOpenChange(false)}>
            {running ? 'Keep going' : 'Keep it'}
          </Button>
        </div>
      </div>
    </ResponsiveSheet>
  );
}
