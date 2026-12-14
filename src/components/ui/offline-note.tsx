import { CloudOff, TriangleAlert } from '@/components/icons';
import { cn } from '@/lib/cn';

export type OfflineNoteProps = {
  /** `note`: the "Needs a connection" note above a form. `bar`: the thin "Offline" bar at the top of a screen. */
  variant?: 'note' | 'bar';
  title?: string;
  /** Detail line of the note. */
  children?: React.ReactNode;
  /** Bar only: sets logged offline and waiting to sync. */
  pending?: number;
  className?: string;
};

export function OfflineNote({
  variant = 'note',
  title = 'Needs a connection',
  children = 'This needs the internet. Check your signal and try again.',
  pending,
  className,
}: OfflineNoteProps) {
  if (variant === 'bar') {
    return (
      <div
        role="status"
        className={cn(
          'min-h-9 flex items-center gap-2 bg-well px-4 text-sm font-bold text-ink',
          className,
        )}
      >
        <CloudOff size={18} className="text-warning" />
        Offline
        <span className="font-semibold text-muted">
          {pending
            ? `· ${pending} ${pending === 1 ? 'set' : 'sets'} waiting to sync`
            : '· showing saved data'}
        </span>
      </div>
    );
  }
  return (
    <div
      role="alert"
      className={cn(
        'flex items-start gap-3 rounded-md bg-well px-4 py-3 text-sm font-semibold',
        className,
      )}
    >
      <TriangleAlert className="mt-px shrink-0 text-warning" />
      <div>
        <p>{title}</p>
        {children ? <p className="mt-0.5 font-medium text-muted">{children}</p> : null}
      </div>
    </div>
  );
}
