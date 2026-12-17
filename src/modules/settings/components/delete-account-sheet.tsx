'use client';

import * as React from 'react';
import { CircleAlert, Download, Trash2, X } from '@/components/icons';
import { Alert, AlertContent, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { OfflineNote } from '@/components/ui/offline-note';
import { Sheet } from '@/components/ui/sheet';
import { TextField } from '@/components/ui/text-field';
import { useIsDesktop } from '@/components/use-media-query';
import { signOut } from '@/lib/auth-client';
import { haptic } from '@/lib/haptics';
import { useOnline } from '@/lib/use-online';
import { clearOfflineData } from '@/modules/offline/clear';
import type { SettingsDto } from '@/server/data/settings';
import { deleteAccount } from '../actions';
import { emailMatches, SETTINGS_ERRORS } from '../schema';
import { deletionRows } from './export-file';

/** A full address, so "sam" while typing is not called wrong yet. */
const looksLikeEmail = (s: string) => /^\S+@\S+\.\S+$/.test(s.trim());

type Failure = { title: string; detail: string } | null;

/**
 * 4i Delete account: a full-height sheet on the phone, an alertdialog on desktop. Counts of
 * what goes, the backups line, Export first, and the typed email that enables Delete forever.
 * On success the offline data is wiped, then the page goes to `/?deleted=1` (0a).
 */
export function DeleteAccountSheet({
  open,
  onOpenChange,
  userId,
  email,
  counts,
  onExport,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  email: string;
  counts: SettingsDto['counts'];
  /** "Export first": the caller closes this and opens 4h. */
  onExport: () => void;
}) {
  const desktop = useIsDesktop();
  const online = useOnline();
  const [typed, setTyped] = React.useState('');
  const [checked, setChecked] = React.useState(false);
  const [serverMismatch, setServerMismatch] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [failure, setFailure] = React.useState<Failure>(null);

  const matches = emailMatches(typed, email);
  const mismatch =
    serverMismatch || (checked && looksLikeEmail(typed) && !matches)
      ? SETTINGS_ERRORS.emailMismatch
      : undefined;

  function change(next: boolean) {
    if (busy) return; // nothing to close while the account is going
    if (!next) {
      setTyped('');
      setChecked(false);
      setServerMismatch(false);
      setFailure(null);
    }
    onOpenChange(next);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setChecked(true);
    if (!matches || !online) return;
    haptic('warning');
    setBusy(true);
    setFailure(null);
    setServerMismatch(false);
    try {
      const res = await deleteAccount({ confirmEmail: typed });
      if (!res.ok) {
        if (res.error === SETTINGS_ERRORS.emailMismatch) setServerMismatch(true);
        else setFailure({ title: "Couldn't delete your account", detail: res.error });
        setBusy(false);
        return;
      }
      // The account is gone, so nothing queued can ever sync: its offline copy goes too, whatever
      // is still waiting (`force`). Then the auth cookies (the sessions are already deleted; this
      // only expires them, so 0a does not send a stale cookie on to /today). Neither failing
      // changes anything for the account.
      await clearOfflineData(userId, { force: true }).catch(() => undefined);
      await signOut().catch(() => undefined);
      window.location.replace(res.data.redirectTo);
    } catch {
      setFailure({
        title: "Couldn't delete your account",
        // The request may have reached the server before the connection dropped.
        detail: 'Check your connection and try again. If it was deleted, signing in will fail.',
      });
      setBusy(false);
    }
  }

  const body = (
    <form onSubmit={submit} noValidate className="pb-2">
      <h2 className="font-display text-head-desk leading-none font-black uppercase">
        Delete your account?
      </h2>
      <p className="mt-3 text-base">
        This deletes your account and everything in it, now. It can&apos;t be undone.
      </p>
      <dl className="mt-4 grid gap-[2px] overflow-hidden rounded-md bg-background">
        {deletionRows(counts).map(([label, n]) => (
          <div
            key={label}
            className="flex items-baseline justify-between bg-well px-4 py-3 text-sm"
          >
            <dt>{label}</dt>
            <dd className="font-display text-num-chip font-black">{n}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm text-muted">
        Encrypted backups age out within 30 days. We&apos;ll email{' '}
        <span className="[overflow-wrap:anywhere]">{email}</span> when it&apos;s done.
      </p>
      <Button variant="secondary" block className="mt-4" onClick={onExport} disabled={busy}>
        <Download />
        Export first
      </Button>
      <TextField
        className="mt-5"
        label="Type your email to confirm"
        type="email"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        placeholder={email}
        value={typed}
        disabled={busy}
        error={mismatch}
        onChange={(e) => {
          setTyped(e.target.value);
          setChecked(false);
          setServerMismatch(false);
        }}
        onBlur={() => setChecked(true)}
      />
      {!online ? <OfflineNote className="mt-3" /> : null}
      {failure ? (
        <Alert tone="bad" className="mt-3">
          <CircleAlert />
          <AlertContent>
            <AlertTitle>{failure.title}</AlertTitle>
            <AlertDescription>{failure.detail}</AlertDescription>
          </AlertContent>
        </Alert>
      ) : null}
      <div className="mt-5 grid gap-2">
        <Button
          type="submit"
          variant="danger-fill"
          pill
          block
          loading={busy}
          disabled={!matches || !online}
        >
          {busy ? (
            'Deleting'
          ) : (
            <>
              <Trash2 />
              Delete forever
            </>
          )}
        </Button>
        <Button variant="ghost" block onClick={() => change(false)} disabled={busy}>
          Cancel
        </Button>
      </div>
    </form>
  );

  if (desktop === null) return null;

  if (desktop) {
    return (
      <Dialog open={open} onOpenChange={change}>
        <DialogContent
          role="alertdialog"
          aria-describedby={undefined}
          showCloseButton={false}
          className="w-[560px] overflow-y-auto"
        >
          <DialogTitle className="sr-only">Delete your account</DialogTitle>
          {body}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Sheet open={open} onOpenChange={change} title="Delete your account" size="full">
      <div className="flex justify-end">
        <Button variant="ghost" size="icon" aria-label="Close" onClick={() => change(false)}>
          <X />
        </Button>
      </div>
      {body}
    </Sheet>
  );
}
