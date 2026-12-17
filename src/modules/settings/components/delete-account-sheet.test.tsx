// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let online = true;
vi.mock('@/lib/use-online', () => ({ useOnline: () => online }));
vi.mock('@/components/use-media-query', () => ({ useIsDesktop: () => true }));
// The overlays themselves are tested with the kit: here only what is inside.
vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ open, children }: { open: boolean; children: React.ReactNode }) =>
    open ? <div>{children}</div> : null,
  DialogContent: ({ children, role }: { children: React.ReactNode; role?: string }) => (
    <div role={role}>{children}</div>
  ),
  DialogTitle: ({ children }: { children: React.ReactNode }) => <h1>{children}</h1>,
}));
vi.mock('@/components/ui/sheet', () => ({ Sheet: () => null }));

const deleteAccount = vi.fn();
vi.mock('../actions', () => ({ deleteAccount: (i: unknown) => deleteAccount(i) }));
const clearOfflineData = vi.fn();
vi.mock('@/modules/offline/clear', () => ({
  clearOfflineData: (u: string, o: unknown) => clearOfflineData(u, o),
}));

const signOut = vi.fn();
vi.mock('@/lib/auth-client', () => ({ signOut: () => signOut() }));

const haptic = vi.hoisted(() => vi.fn());
vi.mock('@/lib/haptics', () => ({ haptic }));

import { DeleteAccountSheet } from './delete-account-sheet';

const EMAIL = 'sam.lift@gmail.com';
const counts = {
  sets: 1284,
  daysLogged: 96,
  fitbitDays: 64,
  habits: 6,
  exercises: 24,
  splitDays: 4,
};
const replace = vi.fn();
const onExport = vi.fn();

function open() {
  return render(
    <DeleteAccountSheet
      open
      onOpenChange={() => undefined}
      userId="u1"
      email={EMAIL}
      counts={counts}
      onExport={onExport}
    />,
  );
}
const field = () => screen.getByLabelText('Type your email to confirm') as HTMLInputElement;
const type = (v: string) => fireEvent.change(field(), { target: { value: v } });
const del = () =>
  screen.getByRole('button', { name: /Delete forever|Deleting/ }) as HTMLButtonElement;

beforeEach(() => {
  online = true;
  vi.stubGlobal('location', { replace });
  clearOfflineData.mockResolvedValue({ cleared: true, pending: 0, failed: 0 });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  deleteAccount.mockReset();
  clearOfflineData.mockReset();
  replace.mockReset();
  onExport.mockReset();
});

describe('DeleteAccountSheet', () => {
  it('is an alertdialog with the counts, the backups line and a disabled Delete', () => {
    open();
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    expect(screen.getByText('1,284')).toBeTruthy();
    expect(screen.getByText('habits and their ticks')).toBeTruthy();
    expect(screen.getByText(/Encrypted backups age out within 30 days/)).toBeTruthy();
    expect(screen.getByText(EMAIL)).toBeTruthy();
    expect(field().getAttribute('type')).toBe('email');
    expect(field().getAttribute('autocomplete')).toBe('off');
    expect(del().disabled).toBe(true);
  });

  it('enables Delete forever when the email matches (trimmed, any case)', () => {
    open();
    type('  SAM.lift@Gmail.com ');
    expect(del().disabled).toBe(false);
  });

  it('shows the mismatch once a full wrong address is left, not while typing', () => {
    open();
    type('sam.lift@gmail.co');
    // a full address, but not yet checked: no message on the keystroke
    expect(screen.queryByText("That isn't this account's email.")).toBeNull();
    fireEvent.blur(field());
    expect(screen.getByText("That isn't this account's email.")).toBeTruthy();
    expect(del().disabled).toBe(true);
    type('sam');
    expect(screen.queryByText("That isn't this account's email.")).toBeNull();
    fireEvent.blur(field());
    expect(screen.queryByText("That isn't this account's email.")).toBeNull();
  });

  it('gives a warning haptic when Delete forever is confirmed, not before or for a mismatch', () => {
    haptic.mockReset();
    deleteAccount.mockResolvedValue({ ok: false, error: 'nope' });
    open();
    type('wrong@x.io');
    fireEvent.click(del());
    expect(haptic).not.toHaveBeenCalled();
    type(EMAIL);
    fireEvent.click(del());
    expect(haptic).toHaveBeenCalledExactlyOnceWith('warning');
  });

  it('on success wipes the offline data (even unsynced), signs out, then replaces the location', async () => {
    signOut.mockResolvedValue({});
    deleteAccount.mockResolvedValue({ ok: true, data: { redirectTo: '/?deleted=1' } });
    open();
    type(EMAIL);
    fireEvent.click(del());
    expect(del().getAttribute('aria-busy')).toBe('true');
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/?deleted=1'));
    expect(deleteAccount).toHaveBeenCalledWith({ confirmEmail: EMAIL });
    // force: the account is gone, so a queued set can never sync and must not keep the copy.
    expect(clearOfflineData).toHaveBeenCalledWith('u1', { force: true });
    expect(clearOfflineData.mock.invocationCallOrder[0]).toBeLessThan(
      signOut.mock.invocationCallOrder[0] ?? 0,
    );
    expect(signOut.mock.invocationCallOrder[0]).toBeLessThan(
      replace.mock.invocationCallOrder[0] ?? 0,
    );
  });

  it('still leaves when wiping the offline data fails', async () => {
    deleteAccount.mockResolvedValue({ ok: true, data: { redirectTo: '/?deleted=1' } });
    clearOfflineData.mockRejectedValue(new Error('idb'));
    signOut.mockRejectedValue(new Error('net'));
    open();
    type(EMAIL);
    fireEvent.click(del());
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/?deleted=1'));
  });

  it('on a lost connection shows the form error and keeps everything', async () => {
    deleteAccount.mockRejectedValue(new Error('network'));
    open();
    type(EMAIL);
    fireEvent.click(del());
    expect(await screen.findByText("Couldn't delete your account")).toBeTruthy();
    // The request may have reached the server, so it does not promise nothing was deleted.
    expect(screen.queryByText(/Nothing was deleted/)).toBeNull();
    expect(screen.getByText(/Check your connection/)).toBeTruthy();
    expect(clearOfflineData).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
    expect(del().disabled).toBe(false);
  });

  it("shows the server's mismatch on the field", async () => {
    deleteAccount.mockResolvedValue({ ok: false, error: "That isn't this account's email." });
    open();
    type(EMAIL);
    fireEvent.click(del());
    expect(await screen.findByText("That isn't this account's email.")).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });

  it('never sends the request offline', () => {
    online = false;
    open();
    type(EMAIL);
    expect(del().disabled).toBe(true);
    fireEvent.submit(field().closest('form') as HTMLFormElement);
    expect(deleteAccount).not.toHaveBeenCalled();
    expect(screen.getByText('Needs a connection')).toBeTruthy();
  });

  it('Export first hands over to 4h', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: /Export first/ }));
    expect(onExport).toHaveBeenCalled();
  });
});
