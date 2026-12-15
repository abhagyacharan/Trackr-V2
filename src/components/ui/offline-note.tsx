import { CloudOff, TriangleAlert } from '@/components/icons';
import { Alert, AlertContent, AlertDescription, AlertTitle } from './alert';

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

/** Offline states, both shadcn `alert`: a note above a form, or the bar at the top of a screen. */
export function OfflineNote({
  variant = 'note',
  title = 'Needs a connection',
  children = 'This needs the internet. Check your signal and try again.',
  pending,
  className,
}: OfflineNoteProps) {
  if (variant === 'bar') {
    return (
      <Alert role="status" variant="bar" tone="warning" className={className}>
        <CloudOff size={18} />
        <span>
          Offline{' '}
          <span className="font-semibold text-muted">
            {pending
              ? `· ${pending} ${pending === 1 ? 'set' : 'sets'} waiting to sync`
              : '· showing saved data'}
          </span>
        </span>
      </Alert>
    );
  }
  return (
    <Alert tone="warning" className={className}>
      <TriangleAlert />
      <AlertContent>
        <AlertTitle className="font-semibold">{title}</AlertTitle>
        {children ? <AlertDescription>{children}</AlertDescription> : null}
      </AlertContent>
    </Alert>
  );
}
