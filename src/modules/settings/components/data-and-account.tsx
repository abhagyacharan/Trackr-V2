'use client';

import * as React from 'react';
import { Download, FileText, KeyRound, ShieldCheck, Smartphone, Trash2 } from '@/components/icons';
import { ItemGroup } from '@/components/ui/item';
import { toast } from '@/components/ui/sonner';
import { FOCUS } from '@/components/ui/styles';
import { cn } from '@/lib/cn';
import { requestPasswordReset } from '@/lib/auth-client';
import { useOnline } from '@/lib/use-online';
import { InstallHint } from '@/modules/today/components/install-hint';
import type { SettingsDto, SignInMethod } from '@/server/data/settings';
import { SignOutButton } from '../sign-out-button';
import { DeleteAccountSheet } from './delete-account-sheet';
import { ExportSheet } from './export-sheet';
import { SettingsRow } from './settings-row';

const NEEDS = 'Needs a connection';

/** True when Trackr runs as an installed app (display-mode standalone, or Safari's flag). */
function useStandalone(): boolean {
  return React.useSyncExternalStore(
    () => () => undefined,
    () =>
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true,
    () => false,
  );
}

/**
 * 4a "Your data and account" plus Sign out and Delete account: Install app, Export your data
 * (4h), Change or Set a password (a reset link by email), Privacy policy, Terms, then the two
 * rows that end a session. Rows that need the server are disabled offline and say why.
 */
export function DataAndAccount({
  userId,
  email,
  methods,
  counts,
}: {
  userId: string;
  email: string;
  methods: SignInMethod[];
  counts: SettingsDto['counts'];
}) {
  const online = useOnline();
  const standalone = useStandalone();
  const [installOpen, setInstallOpen] = React.useState(false);
  const [exportOpen, setExportOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [sending, setSending] = React.useState(false);
  const hasPassword = methods.includes('password');
  const passwordTitle = hasPassword ? 'Change password' : 'Set a password';

  async function sendLink() {
    if (sending || !online) return;
    setSending(true);
    try {
      const res = await requestPasswordReset({ email });
      if (res.error) throw new Error('send failed');
      toast.success('Link sent', {
        description: `Check your email to ${hasPassword ? 'change' : 'set'} your password.`,
      });
    } catch {
      toast.error("Couldn't send the link", {
        description: 'Check your connection and try again.',
      });
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <p className="mx-1 mt-6 mb-2 text-sm font-bold text-muted">Your data and account</p>
      <ItemGroup>
        {standalone ? (
          <SettingsRow icon={<Smartphone />} title="Install app" sub="Already installed" />
        ) : (
          <SettingsRow
            icon={<Smartphone />}
            title="Install app"
            onClick={() => setInstallOpen(true)}
          />
        )}
        <SettingsRow
          icon={<Download />}
          title="Export your data"
          sub={online ? undefined : NEEDS}
          onClick={() => setExportOpen(true)}
          disabled={!online}
        />
        <SettingsRow
          icon={<KeyRound />}
          title={passwordTitle}
          sub={!online ? NEEDS : sending ? 'Sending…' : 'We email you a link'}
          onClick={sendLink}
          disabled={!online || sending}
          chevron={false}
        />
        <SettingsRow icon={<ShieldCheck />} title="Privacy policy" href="/privacy" />
        <SettingsRow icon={<FileText />} title="Terms" href="/terms" />
      </ItemGroup>
      <div className="mt-6">
        <SignOutButton>
          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            disabled={!online}
            className={cn(
              'flex min-h-[56px] w-full items-center gap-3 px-4 py-2 text-left text-base text-bad disabled:cursor-not-allowed disabled:opacity-45',
              FOCUS,
            )}
          >
            <span className="grid size-[36px] shrink-0 place-items-center rounded-sm bg-well">
              <Trash2 />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block leading-[1.25] font-bold">Delete account</span>
              {!online ? <span className="mt-[2px] block text-sm text-muted">{NEEDS}</span> : null}
            </span>
          </button>
        </SignOutButton>
      </div>
      <InstallHint
        enabled={false}
        forceOpen={installOpen}
        onForceClose={() => setInstallOpen(false)}
      />
      <ExportSheet open={exportOpen} onOpenChange={setExportOpen} counts={counts} />
      <DeleteAccountSheet
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        userId={userId}
        email={email}
        counts={counts}
        onExport={() => {
          setDeleteOpen(false);
          setExportOpen(true);
        }}
      />
    </>
  );
}
