// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const router = { replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const signOut = vi.fn<() => Promise<{ error: unknown }>>();
vi.mock('@/lib/auth-client', () => ({ signOut: () => signOut() }));

const syncBeforeSignOut = vi.fn<(userId: string) => Promise<{ pending: number; failed: number }>>();
const clearOfflineData = vi.fn<(userId?: string, opts?: { force?: boolean }) => Promise<unknown>>();
vi.mock('@/modules/offline/clear', () => ({
  syncBeforeSignOut: (userId: string) => syncBeforeSignOut(userId),
  clearOfflineData: (userId?: string, opts?: { force?: boolean }) => clearOfflineData(userId, opts),
}));

vi.mock('@/modules/offline/provider', () => ({ useOfflineEngine: () => ({ userId: 'u1' }) }));

// The sheet itself is tested elsewhere: here only whether it asks, and the buttons in it.
vi.mock('@/components/ui/responsive-sheet', () => ({
  ResponsiveSheet: ({
    open,
    title,
    children,
  }: {
    open: boolean;
    title: string;
    children: React.ReactNode;
  }) =>
    open ? (
      <div role="dialog" aria-label={title}>
        {children}
      </div>
    ) : null,
}));

import { SignOutButton } from './sign-out-button';

function setOnLine(value: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(value);
}

const row = () => screen.getByRole('button', { name: /sign out|signing out/i });

beforeEach(() => {
  signOut.mockResolvedValue({ error: null });
  clearOfflineData.mockResolvedValue({ cleared: true, pending: 0, failed: 0 });
  syncBeforeSignOut.mockResolvedValue({ pending: 0, failed: 0 });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  signOut.mockReset();
  clearOfflineData.mockReset();
  syncBeforeSignOut.mockReset();
  router.replace.mockReset();
});

describe('SignOutButton', () => {
  it('offline: disabled with "Needs a connection", and follows the online event', () => {
    setOnLine(false);
    render(<SignOutButton />);
    expect(row()).toHaveProperty('disabled', true);
    expect(screen.getByText('Needs a connection')).toBeTruthy();
    fireEvent.click(row());
    expect(syncBeforeSignOut).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).toBeNull(); // no tap-then-error

    act(() => {
      setOnLine(true);
      window.dispatchEvent(new Event('online'));
    });
    expect(row()).toHaveProperty('disabled', false);
    expect(screen.queryByText('Needs a connection')).toBeNull();
  });

  it('online with everything synced: signs out on the server, then deletes the offline data', async () => {
    setOnLine(true);
    const order: string[] = [];
    syncBeforeSignOut.mockImplementation(async () => {
      order.push('sync');
      return { pending: 0, failed: 0 };
    });
    signOut.mockImplementation(async () => {
      order.push('signOut');
      return { error: null };
    });
    clearOfflineData.mockImplementation(async () => {
      order.push('clear');
      return { cleared: true, pending: 0, failed: 0 };
    });
    render(<SignOutButton />);
    fireEvent.click(row());
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
    expect(order).toEqual(['sync', 'signOut', 'clear']);
    expect(syncBeforeSignOut).toHaveBeenCalledWith('u1');
    expect(clearOfflineData).toHaveBeenCalledWith('u1', { dropFailed: true });
  });

  it('stops, deleting nothing, while anything is still waiting to sync', async () => {
    setOnLine(true);
    syncBeforeSignOut.mockResolvedValue({ pending: 2, failed: 1 });
    render(<SignOutButton />);
    fireEvent.click(row());
    expect(
      (await screen.findByRole('alert')).textContent?.includes(
        "Couldn't sign out. Check your connection, then try again.",
      ),
    ).toBe(true);
    expect(signOut).not.toHaveBeenCalled();
    expect(clearOfflineData).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull(); // no "anyway" for waiting items
  });

  it('asks before dropping sets the server rejected; "anyway" checks again, then signs out', async () => {
    setOnLine(true);
    syncBeforeSignOut.mockResolvedValue({ pending: 0, failed: 2 });
    render(<SignOutButton />);
    fireEvent.click(row());
    const dialog = await screen.findByRole('dialog', {
      name: "2 sets haven't synced yet. Sign out anyway?",
    });
    expect(signOut).not.toHaveBeenCalled();
    expect(clearOfflineData).not.toHaveBeenCalled();
    fireEvent.click(dialog.querySelector('button')!); // Sign out anyway
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
    expect(syncBeforeSignOut).toHaveBeenCalledTimes(2);
    expect(clearOfflineData).toHaveBeenCalledWith('u1', { dropFailed: true });
  });

  it('"anyway" still refuses if something was queued meanwhile and did not sync', async () => {
    setOnLine(true);
    syncBeforeSignOut
      .mockResolvedValueOnce({ pending: 0, failed: 1 })
      .mockResolvedValueOnce({ pending: 1, failed: 1 });
    render(<SignOutButton />);
    fireEvent.click(row());
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(dialog.querySelector('button')!);
    await screen.findByRole('alert');
    expect(signOut).not.toHaveBeenCalled();
    expect(clearOfflineData).not.toHaveBeenCalled();
  });

  it('keeps what another tab queued after the last sync, and says so', async () => {
    setOnLine(true);
    // Synced at the check; by the time the server signed out, another tab had queued 2.
    clearOfflineData.mockResolvedValue({ cleared: false, pending: 2, failed: 0 });
    render(<SignOutButton />);
    fireEvent.click(row());
    const note = await screen.findByRole('status');
    expect(note.textContent).toContain(
      "Signed out. 2 changes on this device haven't synced. They're kept here",
    );
    expect(signOut).toHaveBeenCalled();
    expect(clearOfflineData).toHaveBeenCalledWith('u1', { dropFailed: true });
    expect(clearOfflineData).not.toHaveBeenCalledWith('u1', { force: true });
    expect(router.replace).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(router.replace).toHaveBeenCalledWith('/');
  });

  it('keeps everything when the server sign-out fails', async () => {
    setOnLine(true);
    signOut.mockResolvedValue({ error: { message: 'nope' } });
    render(<SignOutButton />);
    fireEvent.click(row());
    await screen.findByRole('alert');
    expect(clearOfflineData).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });
});
