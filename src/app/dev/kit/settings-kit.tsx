'use client';

import * as React from 'react';
import { Download, Globe } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { ItemGroup } from '@/components/ui/item';
import { AccountCard } from '@/modules/settings/components/account-card';
import { DeleteAccountSheet } from '@/modules/settings/components/delete-account-sheet';
import { ExportSheet } from '@/modules/settings/components/export-sheet';
import { SettingsRow } from '@/modules/settings/components/settings-row';

// The kit's M4 sections (screens 4a, 4h, 4i): the account card in its states, a settings list,
// and the export and delete sheets. Delete here would call the real action, which refuses an
// email that is not the signed-in account's, so the kit's address never matches.

const COUNTS = {
  sets: 1284,
  daysLogged: 96,
  fitbitDays: 64,
  habits: 6,
  exercises: 24,
  splitDays: 4,
};

export function SettingsKit({ H2 }: { H2: string }) {
  const [exportOpen, setExportOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  return (
    <>
      <section className="grid gap-3">
        <h2 className={H2}>Account card (4a)</h2>
        <AccountCard
          email="sam.lift@gmail.com"
          name="Sam"
          methods={['google', 'password']}
          emailVerified
        />
        <AccountCard
          email="a.very.long.address.that.has.to.wrap@example-university.ac.uk"
          name=""
          methods={['password']}
          emailVerified={false}
        />
      </section>
      <section className="grid gap-3">
        <h2 className={H2}>Settings rows (4a)</h2>
        <ItemGroup>
          <SettingsRow
            icon={<Globe />}
            title="Time zone"
            value="Europe/London"
            onClick={() => {}}
          />
          <SettingsRow
            icon={<Download />}
            title="Export your data"
            sub="Needs a connection"
            onClick={() => {}}
            disabled
          />
          <SettingsRow icon={<Globe />} title="Privacy policy" href="/privacy" />
        </ItemGroup>
      </section>
      <section className="grid gap-3">
        <h2 className={H2}>Export and delete (4h, 4i)</h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setExportOpen(true)}>
            Open export
          </Button>
          <Button variant="danger" onClick={() => setDeleteOpen(true)}>
            Open delete
          </Button>
          <Button variant="danger-fill">Delete forever</Button>
        </div>
        <ExportSheet open={exportOpen} onOpenChange={setExportOpen} counts={COUNTS} />
        <DeleteAccountSheet
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          userId="kit"
          email="sam.lift@gmail.com"
          counts={COUNTS}
          onExport={() => {
            setDeleteOpen(false);
            setExportOpen(true);
          }}
        />
      </section>
    </>
  );
}
