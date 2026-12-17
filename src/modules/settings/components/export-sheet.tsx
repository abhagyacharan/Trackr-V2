'use client';

import * as React from 'react';
import { CircleAlert, CircleCheck, Check, Download } from '@/components/icons';
import { Alert, AlertContent, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { OfflineNote } from '@/components/ui/offline-note';
import { RadioChoice, RadioGroup } from '@/components/ui/radio-group';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { useOnline } from '@/lib/use-online';
import { SheetHeader } from '@/modules/today/components/sheet-header';
import type { SettingsDto } from '@/server/data/settings';
import {
  filenameFromDisposition,
  formatSize,
  includedLines,
  type ExportFormat,
} from './export-file';

type State =
  | { kind: 'idle' }
  | { kind: 'preparing' }
  | { kind: 'ready'; name: string; size: string }
  | { kind: 'error'; limited: boolean };

/** The browser saves the blob under the name the server gave. */
function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * 4h Export your data: JSON or CSV, what is included (with the user's counts), then Download.
 * The file is fetched from /api/export and saved from the browser, so the page stays put.
 * States: default, preparing, ready (name and size), error ("Couldn't prepare the file", and a
 * distinct line when the hourly limit was hit).
 */
export function ExportSheet({
  open,
  onOpenChange,
  counts,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  counts: SettingsDto['counts'];
}) {
  const online = useOnline();
  const [format, setFormat] = React.useState<ExportFormat>('json');
  const [state, setState] = React.useState<State>({ kind: 'idle' });
  const busy = state.kind === 'preparing';

  async function download() {
    if (busy || !online) return;
    setState({ kind: 'preparing' });
    try {
      const res = await fetch(`/api/export?format=${format}`, { cache: 'no-store' });
      if (!res.ok) {
        setState({ kind: 'error', limited: res.status === 429 });
        return;
      }
      const blob = await res.blob();
      const name = filenameFromDisposition(res.headers.get('Content-Disposition'), format);
      saveBlob(blob, name);
      setState({ kind: 'ready', name, size: formatSize(blob.size) });
    } catch {
      setState({ kind: 'error', limited: false });
    }
  }

  function chooseFormat(next: string) {
    if (busy) return;
    setFormat(next === 'csv' ? 'csv' : 'json');
    setState({ kind: 'idle' });
  }

  return (
    <ResponsiveSheet open={open} onOpenChange={onOpenChange} title="Export your data">
      <SheetHeader title="Export your data" action="Close" onAction={() => onOpenChange(false)}>
        <p>Everything you&apos;ve put into Trackr, as a file.</p>
      </SheetHeader>
      <RadioGroup
        aria-label="Format"
        value={format}
        onValueChange={chooseFormat}
        disabled={busy}
        className="mt-4"
      >
        <RadioChoice value="json" className="bg-well">
          <span className="block font-bold">JSON</span>
          <span className="block text-sm text-muted">
            One file. Best for moving to another app.
          </span>
        </RadioChoice>
        <RadioChoice value="csv" className="bg-well">
          <span className="block font-bold">CSV</span>
          <span className="block text-sm text-muted">A zip, one spreadsheet per table.</span>
        </RadioChoice>
      </RadioGroup>
      <p className="mt-5 text-sm font-bold text-muted">Included</p>
      <ul className="mt-2 grid gap-[6px] text-sm">
        {includedLines(counts).map((line) => (
          <li key={line} className="flex items-center gap-2">
            <Check size={16} className="text-good" />
            {line}
          </li>
        ))}
      </ul>
      {!online ? <OfflineNote className="mt-4" /> : null}
      {state.kind === 'ready' ? (
        <Alert role="status" tone="good" className="mt-4">
          <CircleCheck />
          <AlertContent>
            <AlertTitle className="[overflow-wrap:anywhere]">{state.name}</AlertTitle>
            <AlertDescription>{state.size} · saved to your downloads</AlertDescription>
          </AlertContent>
        </Alert>
      ) : null}
      {state.kind === 'error' ? (
        <Alert tone="bad" className="mt-4">
          <CircleAlert />
          <AlertContent>
            <AlertTitle>Couldn&apos;t prepare the file</AlertTitle>
            <AlertDescription>
              {state.limited
                ? "You've exported a few times already. Try again in an hour."
                : 'Check your connection and try again.'}
            </AlertDescription>
          </AlertContent>
        </Alert>
      ) : null}
      <Button pill block loading={busy} disabled={!online} onClick={download} className="mt-5">
        {busy ? (
          'Preparing'
        ) : state.kind === 'error' ? (
          'Try again'
        ) : (
          <>
            <Download />
            {state.kind === 'ready' ? 'Download again' : 'Download'}
          </>
        )}
      </Button>
    </ResponsiveSheet>
  );
}
