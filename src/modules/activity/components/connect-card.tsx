import { Check, CircleAlert, X } from '@/components/icons';
import { Alert, AlertContent, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FOCUS } from '@/components/ui/styles';
import { cn } from '@/lib/cn';
import { Trash } from './icons';

// 3a "Not connected" (screen 3a connect, denied): what Trackr reads (activity; since M6 sleep,
// resting heart rate and HRV, which can be unticked on Google's page) and never reads, before
// Google's consent page; after a failed return from Google, what happened and Try again. Connect
// is activity's blue button (btn-act) and a plain link to GET /api/google/connect (a 302 to
// Google). Invite-only while in testing (spec m3 decided 1): a mailto to FITBIT_ACCESS_CONTACT,
// the address also as text; the line is left out when it is not set.

/** The `?error=` values GET /api/google/callback sends back to /activity. */
export type ConnectError = 'denied' | 'no_fitbit' | 'state' | 'scope' | 'failed';

export const CONNECT_ERRORS: Record<ConnectError, { title: string; detail: string }> = {
  denied: {
    title: 'Not connected',
    detail: "Access wasn't allowed on Google's page. Nothing was read.",
  },
  no_fitbit: {
    title: 'No Fitbit on that Google account',
    detail:
      'Google has no Fitbit data for the account you picked. Choose the Google account your Fitbit app uses. Nothing was kept.',
  },
  state: {
    title: 'Not connected',
    detail:
      'The answer from Google came back too late or in another window. Nothing was read; start again from here.',
  },
  scope: {
    title: 'Not connected',
    detail:
      "Activity and fitness wasn't ticked on Google's page, so Trackr can't read your steps. Nothing was read.",
  },
  failed: {
    title: "Couldn't connect",
    detail: 'Something went wrong while talking to Google. Nothing was read.',
  },
};

export function isConnectError(v: string | null | undefined): v is ConnectError {
  return !!v && Object.prototype.hasOwnProperty.call(CONNECT_ERRORS, v);
}

export const CONNECT_HREF = '/api/google/connect';

/** "Invite-only while in testing · Request access", the address as text under it. */
export function InviteOnly({ contact, className }: { contact: string | null; className?: string }) {
  if (!contact) return null;
  const mailto = `mailto:${contact}?subject=${encodeURIComponent('Trackr Fitbit access')}`;
  return (
    <div className={cn('text-center text-xs text-muted', className)}>
      <p>
        Invite-only while in testing ·{' '}
        <a href={mailto} className={cn('rounded-sm font-bold text-ink underline', FOCUS)}>
          Request access
        </a>
      </p>
      <p>Write to {contact} from the Google account your Fitbit uses.</p>
    </div>
  );
}

/** Connect (or Reconnect) Fitbit: the blue button, a link while online, disabled offline. */
export function ConnectButton({
  children,
  offline = false,
  className,
}: {
  children: React.ReactNode;
  offline?: boolean;
  className?: string;
}) {
  if (offline) {
    return (
      <Button variant="act" block disabled className={className}>
        {children}
      </Button>
    );
  }
  return (
    <Button variant="act" block asChild className={className}>
      <a href={CONNECT_HREF}>{children}</a>
    </Button>
  );
}

export function ConnectCard({
  error = null,
  accessContact,
  offline = false,
  className,
}: {
  error?: ConnectError | null;
  accessContact: string | null;
  offline?: boolean;
  className?: string;
}) {
  const err = error ? CONNECT_ERRORS[error] : null;
  return (
    <section
      aria-labelledby="connect-h"
      className={cn('rounded-md bg-surface px-4 py-5', className)}
    >
      <h2 id="connect-h" className="text-lg font-extrabold">
        Connect Fitbit
      </h2>
      <p className="mt-1 text-sm text-muted">
        See your steps, sleep and heart next to your gym days. Trackr reads a few numbers a day
        through Google, and nothing else.
      </p>
      <ul className="mt-3 grid gap-2 text-sm">
        <li className="flex items-center gap-2">
          <Check size={18} className="text-act" />
          Steps, active minutes, calories, distance
        </li>
        <li className="flex items-center gap-2">
          <Check size={18} className="shrink-0 text-act" />
          Sleep, resting heart rate, HRV (you can untick these on Google&apos;s page)
        </li>
        <li className="flex items-center gap-2 text-muted">
          <X size={18} className="shrink-0" />
          Heart rate only while you time an activity; never location, weight or anything else
        </li>
        <li className="flex items-center gap-2 text-muted">
          <Trash size={18} />
          Disconnect any time; it deletes the synced data
        </li>
      </ul>
      {err ? (
        <Alert tone="bad" className="mt-4" data-error={error}>
          <CircleAlert />
          <AlertContent>
            <AlertTitle>{err.title}</AlertTitle>
            <AlertDescription>{err.detail}</AlertDescription>
          </AlertContent>
        </Alert>
      ) : null}
      <ConnectButton offline={offline} className="mt-5">
        {err ? 'Try again' : 'Connect Fitbit'}
      </ConnectButton>
      <p className="mt-2 text-center text-xs text-muted">
        {offline
          ? 'Connecting needs the internet.'
          : 'Google asks you to allow this on its own page.'}
      </p>
      <InviteOnly contact={accessContact} className="mt-3" />
    </section>
  );
}
