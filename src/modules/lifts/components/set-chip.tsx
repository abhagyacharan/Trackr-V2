'use client';

import * as React from 'react';
import { motion } from 'motion/react';
import { CloudOff, TriangleAlert } from '@/components/icons';
import { DURATION, EASE_OUT } from '@/components/motion';
import { FOCUS } from '@/components/ui/styles';
import { cn } from '@/lib/cn';

/** How far a chip is swiped left before it deletes (px). */
const SWIPE_DELETE = 64;

/**
 * One of the sheet's sets (the prototypes' .setrow .set): "20 × 6" in display type. A PR set
 * is solid plate red and says PR in words, with one 120 ms pop (1 → 1.06 → 1) when it turns
 * red. Waiting to sync: a hairline outline and a cloud-off icon; sync failed: an amber outline
 * and a warning icon; the set being edited: an ink outline. Tap to edit; swipe left to delete.
 */
export function SetChip({
  text,
  pr,
  pending,
  failed,
  editing,
  onSelect,
  onSwipeDelete,
}: {
  text: string;
  pr: boolean;
  pending: boolean;
  failed: boolean;
  editing: boolean;
  onSelect: () => void;
  onSwipeDelete: () => void;
}) {
  const dragged = React.useRef(false);
  const state = failed ? ', could not sync' : pending ? ', waiting to sync' : '';
  return (
    <motion.button
      type="button"
      layout="position"
      aria-label={`${text}${pr ? ', PR' : ''}${state}`}
      aria-pressed={editing}
      data-pr={pr || undefined}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0, scale: pr ? [1, 1.06, 1] : 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={{
        default: { duration: DURATION.base, ease: EASE_OUT },
        scale: { duration: DURATION.fast, ease: EASE_OUT },
      }}
      drag="x"
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={{ left: 0.6, right: 0 }}
      dragSnapToOrigin
      onDragStart={() => {
        dragged.current = true;
      }}
      onDragEnd={(_, info) => {
        if (info.offset.x < -SWIPE_DELETE) onSwipeDelete();
        // the click that ends a drag is not a tap
        setTimeout(() => {
          dragged.current = false;
        }, 0);
      }}
      onClick={() => {
        if (!dragged.current) onSelect();
      }}
      className={cn(
        'relative inline-flex min-h-tap touch-pan-y items-center gap-[6px] rounded-sm bg-well px-3 font-display text-num-chip font-extrabold text-ink tabular-nums',
        FOCUS,
        pr && 'bg-pr-fill text-on-pr',
        pending && !pr && 'bg-transparent shadow-[inset_0_0_0_1.5px_var(--hairline)]',
        failed && 'bg-transparent shadow-[inset_0_0_0_2px_var(--warning)]',
        editing && 'shadow-[inset_0_0_0_3px_var(--ink)]',
      )}
    >
      {/* the name is the label; the PR tag is visible text after a real space, so they match */}
      <span>
        {text}
        {pr ? (
          <>
            {' '}
            <span className="rounded-sm bg-on-pr px-[5px] py-px align-[3px] font-body text-xs font-extrabold tracking-[.04em] text-pr-fill">
              PR
            </span>
          </>
        ) : null}
      </span>
      {failed ? (
        <TriangleAlert size={16} className="text-warning" />
      ) : pending ? (
        <CloudOff size={16} className={pr ? undefined : 'text-muted'} />
      ) : null}
    </motion.button>
  );
}
