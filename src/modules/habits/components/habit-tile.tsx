'use client';

import { Check } from '@/components/icons';
import { FOCUS } from '@/components/ui/styles';
import { cn } from '@/lib/cn';
import { haptic } from '@/lib/haptics';

/**
 * A habit as a checkbox tile (1a, the Show all sheet; _app.js habitTile): a ring that fills
 * green with a check (fast 120 ms, ease-out, no bounce; instant under reduced motion because
 * the duration token is 0 there) and the name on one line. `saved`: ticked with no signal and
 * kept on this phone until it syncs (screen readers only).
 */
export function HabitTile({
  name,
  done,
  saved = false,
  onToggle,
  className,
}: {
  name: string;
  done: boolean;
  saved?: boolean;
  onToggle: (done: boolean) => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      data-card=""
      onClick={() => {
        haptic('select');
        onToggle(!done);
      }}
      className={cn(
        'flex h-12 min-w-0 items-center gap-[10px] rounded-md bg-surface pr-3 pl-[10px] text-left text-sm font-semibold text-ink',
        'transition-transform duration-fast ease-out active:scale-[.98]',
        FOCUS,
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'grid size-[22px] shrink-0 place-items-center rounded-full transition-colors duration-fast ease-out',
          done ? 'bg-good text-on-good' : 'shadow-[inset_0_0_0_2px_var(--muted)]',
        )}
      >
        {done ? <Check size={14} strokeWidth={3} /> : null}
      </span>
      <span className="min-w-0 truncate">{name}</span>
      {saved && done ? <span className="sr-only">, saved on this phone</span> : null}
    </button>
  );
}
