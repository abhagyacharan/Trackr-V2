// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let online = true;
vi.mock('@/lib/use-online', () => ({ useOnline: () => online }));
// Their own tests cover them: here only that the rows open them.
vi.mock('../sign-out-button', () => ({
  SignOutButton: ({ children }: { children?: React.ReactNode }) => (
    <div>
      <button type="button">Sign out</button>
      {children}
    </div>
  ),
}));
vi.mock('@/modules/today/components/install-hint', () => ({
  InstallHint: ({ forceOpen }: { forceOpen?: boolean }) =>
    forceOpen ? <div role="dialog" aria-label="Install Trackr" /> : null,
}));
vi.mock('./export-sheet', () => ({
  ExportSheet: ({ open }: { open: boolean }) =>
    open ? <div role="dialog" aria-label="Export your data" /> : null,
}));
vi.mock('./delete-account-sheet', () => ({
  DeleteAccountSheet: ({ open, onExport }: { open: boolean; onExport: () => void }) =>
    open ? (
      <div role="alertdialog" aria-label="Delete your account">
        <button type="button" onClick={onExport}>
          export first
        </button>
      </div>
    ) : null,
}));
const requestPasswordReset = vi.fn();
vi.mock('@/lib/auth-client', () => ({
  requestPasswordReset: (i: unknown) => requestPasswordReset(i),
}));
const toastSuccess = vi.fn();
const toastError = vi.fn();
vi.mock('@/components/ui/sonner', () => ({
  toast: {
    success: (...a: unknown[]) => toastSuccess(...a),
    error: (...a: unknown[]) => toastError(...a),
  },
}));

import { DataAndAccount } from './data-and-account';

const counts = { sets: 1, daysLogged: 1, fitbitDays: 0, habits: 0, exercises: 1, splitDays: 1 };
const view = (methods: ('google' | 'password')[] = ['google', 'password']) =>
  render(<DataAndAccount userId="u1" email="sam@example.com" methods={methods} counts={counts} />);

beforeEach(() => {
  online = true;
  window.matchMedia = vi.fn(
    () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as never,
  );
  requestPasswordReset.mockResolvedValue({ error: null });
});
afterEach(() => {
  cleanup();
  requestPasswordReset.mockReset();
  toastSuccess.mockReset();
  toastError.mockReset();
});

describe('DataAndAccount', () => {
  it('says Change password when the account has one, and sends the link', async () => {
    view();
    expect(screen.queryByText('Set a password')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Change password/ }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalled());
    expect(requestPasswordReset).toHaveBeenCalledWith({ email: 'sam@example.com' });
  });

  it('says Set a password for a Google-only account', () => {
    view(['google']);
    expect(screen.getByRole('button', { name: /Set a password/ })).toBeTruthy();
    expect(screen.queryByText('Change password')).toBeNull();
    expect(screen.getByText('We email you a link')).toBeTruthy();
  });

  it('toasts when the link could not be sent', async () => {
    requestPasswordReset.mockResolvedValue({ error: { status: 500 } });
    view();
    fireEvent.click(screen.getByRole('button', { name: /Change password/ }));
    await waitFor(() => expect(toastError).toHaveBeenCalled());
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it('links Privacy policy and Terms', () => {
    view();
    expect(screen.getByRole('link', { name: /Privacy policy/ }).getAttribute('href')).toBe(
      '/privacy',
    );
    expect(screen.getByRole('link', { name: /Terms/ }).getAttribute('href')).toBe('/terms');
  });

  it('opens Install', () => {
    view();
    fireEvent.click(screen.getByRole('button', { name: /Install app/ }));
    expect(screen.getByRole('dialog', { name: 'Install Trackr' })).toBeTruthy();
  });

  it('opens Export, and from Delete "Export first" opens Export', () => {
    view();
    fireEvent.click(screen.getByRole('button', { name: /Export your data/ }));
    expect(screen.getByRole('dialog', { name: 'Export your data' })).toBeTruthy();
    cleanup();
    view();
    fireEvent.click(screen.getByRole('button', { name: /Delete account/ }));
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    fireEvent.click(screen.getByText('export first'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Export your data' })).toBeTruthy();
  });

  it('is read-only offline: server rows are disabled and say why', async () => {
    online = false;
    view();
    for (const name of [/Export your data/, /Change password/, /Delete account/]) {
      const b = screen.getByRole('button', { name }) as HTMLButtonElement;
      expect(b.disabled).toBe(true);
      expect(b.textContent).toContain('Needs a connection');
    }
    await act(async () => fireEvent.click(screen.getByRole('button', { name: /Change password/ })));
    expect(requestPasswordReset).not.toHaveBeenCalled();
  });
});
