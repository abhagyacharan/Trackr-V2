// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GoogleConnectionDto } from '@/modules/activity/types';

const router = { replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/settings/google',
}));
vi.mock('next/link', () => ({
  default: ({ href, ...rest }: React.ComponentProps<'a'>) => <a href={href} {...rest} />,
}));
vi.mock('@/modules/offline/keep-page-offline', () => ({ KeepPageOffline: () => null }));
vi.mock('@/components/shell/shell-panel', () => ({ ShellPanel: () => null }));
const online = vi.hoisted(() => ({ value: true }));
vi.mock('@/lib/use-online', () => ({ useOnline: () => online.value }));
vi.mock('@/components/use-media-query', () => ({ useIsDesktop: () => false }));

const engine = vi.hoisted(() => ({ deleteCache: vi.fn() }));
vi.mock('@/modules/offline/provider', () => ({ useOfflineEngine: () => engine }));

const disconnectGoogle = vi.hoisted(() => vi.fn());
vi.mock('@/modules/activity/actions', () => ({ disconnectGoogle }));

// The sheet itself is tested elsewhere: here only whether it is open, and what is in it.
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

import { GoogleSettings } from './google-settings';

const conn = (c: Partial<GoogleConnectionDto> = {}): GoogleConnectionDto => ({
  status: 'active',
  googleEmail: null,
  lastSyncedAt: '2026-12-13T18:20:00Z',
  accessEndsAt: '2026-12-19T12:00:00Z',
  lastError: null,
  syncedDays: { count: 64, first: '2026-10-11', last: '2026-12-13' },
  grants: { sleep: false, heart: false },
  ...c,
});
const show = (c: Partial<GoogleConnectionDto> = {}, enabled = true) =>
  render(<GoogleSettings initial={conn(c)} timeZone="Europe/London" enabled={enabled} />);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-13T20:00:00Z'));
  online.value = true;
  vi.clearAllMocks();
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
  vi.unstubAllGlobals();
});

describe('4f statuses', () => {
  it('Connected: reads, last sync, access end, Disconnect and Sync now; no account row', () => {
    show();
    expect(screen.getByText('Connected')).toBeTruthy();
    expect(screen.getByText('Steps, active minutes, calories, distance')).toBeTruthy();
    expect(screen.getByText('Today 18:20', { exact: false })).toBeTruthy();
    expect(screen.getByText(/Sat 19 Dec/)).toBeTruthy();
    expect(screen.queryByText('Google account')).toBeNull();
    expect(screen.queryByText('null')).toBeNull();
    expect(screen.getByRole('button', { name: 'Disconnect' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sync now' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Connect|Reconnect/ })).toBeNull();
  });

  it('Connected with both grants: reads all, nothing not allowed, no Add button', () => {
    show({ grants: { sleep: true, heart: true } });
    expect(
      screen.getByText('Steps, active minutes, calories, distance, sleep, resting heart rate, HRV'),
    ).toBeTruthy();
    expect(screen.queryByText('Not allowed')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Add sleep and heart rate' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Sync now' })).toBeTruthy();
  });

  it('Connected with no grants: Not allowed names both, Add sleep and heart rate links to connect', () => {
    show();
    expect(screen.getByText('Not allowed')).toBeTruthy();
    expect(screen.getByText('Sleep, resting heart rate, HRV')).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Add sleep and heart rate' });
    expect(link.getAttribute('href')).toBe('/api/google/connect');
    expect(screen.getByRole('button', { name: 'Disconnect' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sync now' })).toBeTruthy();
  });

  it('Sleep only: heart is not allowed and can be added', () => {
    show({ grants: { sleep: true, heart: false } });
    expect(screen.getByText('Steps, active minutes, calories, distance, sleep')).toBeTruthy();
    expect(screen.getByText('Not allowed').nextSibling?.textContent).toBe(
      'Resting heart rate, HRV',
    );
    expect(screen.getByRole('link', { name: 'Add sleep and heart rate' })).toBeTruthy();
  });

  it('Heart only: sleep is not allowed and can be added', () => {
    show({ grants: { sleep: false, heart: true } });
    expect(
      screen.getByText('Steps, active minutes, calories, distance, resting heart rate, HRV'),
    ).toBeTruthy();
    expect(screen.getByText('Not allowed').nextSibling?.textContent).toBe('Sleep');
    expect(screen.getByRole('link', { name: 'Add sleep and heart rate' })).toBeTruthy();
  });

  it('Not connected and Expired never show Not allowed or Add', () => {
    show({ status: 'none' });
    expect(screen.queryByText('Not allowed')).toBeNull();
    expect(
      screen.getByText('Heart rate outside your activities, location, weight, anything else'),
    ).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Add sleep and heart rate' })).toBeNull();
    cleanup();
    show({ status: 'expired' });
    expect(screen.queryByText('Not allowed')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Add sleep and heart rate' })).toBeNull();
  });

  it('shows the account row only when an email is known', () => {
    show({ googleEmail: 'a@example.com' });
    expect(screen.getByText('a@example.com')).toBeTruthy();
  });

  it('Expired: Needs reconnecting, the end date, a blue Reconnect link, delete data', () => {
    show({ status: 'expired', accessEndsAt: '2026-12-11T12:00:00Z' });
    expect(screen.getByText('Needs reconnecting')).toBeTruthy();
    expect(screen.getByText(/Google ended access on Fri 11 Dec/)).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Reconnect Fitbit' });
    expect(link.getAttribute('href')).toBe('/api/google/connect');
    expect(screen.getByRole('button', { name: 'Disconnect and delete data' })).toBeTruthy();
    expect(screen.queryByText('Access ends')).toBeNull();
  });

  it('Not connected: Connect Fitbit and what is never read; no Disconnect', () => {
    show({ status: 'none', lastSyncedAt: null, accessEndsAt: null });
    expect(screen.getByText('Not connected')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Connect Fitbit' }).getAttribute('href')).toBe(
      '/api/google/connect',
    );
    expect(screen.getByText(/Heart rate outside your activities/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Disconnect/ })).toBeNull();
  });

  it('Not connected on a server without the Health API: nothing to press', () => {
    show({ status: 'none' }, false);
    expect(screen.getByText("Fitbit isn't set up on this server.")).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Connect Fitbit' })).toBeNull();
  });

  it('Sync failed when there is a last error: Try again and Disconnect', () => {
    show({ status: 'error', lastError: 'http_500' });
    expect(screen.getByText('Sync failed')).toBeTruthy();
    expect(screen.getByText('Last good sync')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Disconnect' })).toBeTruthy();
  });

  it('offline: the buttons that need a connection are off', () => {
    online.value = false;
    show();
    expect((screen.getByRole('button', { name: 'Sync now' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect((screen.getByRole('button', { name: 'Disconnect' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });
});

describe('Sync now', () => {
  it('shows Syncing, then Synced HH:MM in place and the new last sync', async () => {
    let finish: (r: Response) => void = () => undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>((r) => (finish = r))),
    );
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Sync now' }));
    const busy = await screen.findByRole('button', { name: 'Syncing' });
    expect(busy.getAttribute('aria-busy')).toBe('true');
    await act(async () => {
      finish(
        Response.json({
          ok: true,
          data: { status: 'active', lastSyncedAt: '2026-12-13T19:43:00Z', error: null },
        }),
      );
    });
    expect(await screen.findByRole('button', { name: 'Synced 19:43' })).toBeTruthy();
    expect(screen.getByText('Today 19:43', { exact: false })).toBeTruthy();
    expect(fetch).toHaveBeenCalledWith('/api/activity/sync', { method: 'POST' });
  });

  it('a failed request says so and leaves Sync now to try again', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(Response.json({ ok: false }, { status: 500 }))),
    );
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Sync now' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Couldn't sync/);
    expect(screen.getByRole('button', { name: 'Sync now' })).toBeTruthy();
  });

  it('an expired answer turns the page to Needs reconnecting', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          Response.json({
            ok: true,
            data: { status: 'expired', lastSyncedAt: '2026-12-13T18:20:00Z', error: null },
          }),
        ),
      ),
    );
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Sync now' }));
    expect(await screen.findByText('Needs reconnecting')).toBeTruthy();
  });
});

describe('4g Disconnect', () => {
  it('says how many days go and their range, and what stays', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    const dialog = screen.getByRole('dialog', { name: 'Disconnect Fitbit?' });
    expect(dialog.textContent).toContain('64 days');
    expect(dialog.textContent).toContain('11 Oct to 13 Dec 2026');
    expect(dialog.textContent).toContain('Your lifts, PRs, streak and habits stay');
  });

  it('says 1 day, and none when nothing is stored', () => {
    show({ syncedDays: { count: 1, first: '2026-12-13', last: '2026-12-13' } });
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    expect(screen.getByRole('dialog').textContent).toContain('1 day');
    cleanup();
    show({ syncedDays: { count: 0, first: null, last: null } });
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    expect(screen.getByRole('dialog').textContent).toContain('No synced days are stored');
  });

  it('works: Disconnecting while it runs, then back on 4f as Not connected', async () => {
    let finish: (r: unknown) => void = () => undefined;
    disconnectGoogle.mockReturnValue(new Promise((r) => (finish = r)));
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect and delete data' }));
    const busy = await screen.findByRole('button', { name: 'Disconnecting' });
    expect(busy.getAttribute('aria-busy')).toBe('true');
    expect((screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(disconnectGoogle).toHaveBeenCalledWith({});
    await act(async () => finish({ ok: true, data: {} }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText('Not connected')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Connect Fitbit' })).toBeTruthy();
    expect(router.refresh).toHaveBeenCalled();
    // 3a's offline copy of the deleted days goes too.
    expect(engine.deleteCache).toHaveBeenCalledWith('activity');
  });

  it('fails: stays open, says nothing was deleted, offers Try again', async () => {
    disconnectGoogle.mockResolvedValueOnce({ ok: false, error: 'server' });
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect and delete data' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Nothing was deleted');
    expect(screen.getByRole('dialog')).toBeTruthy();
    disconnectGoogle.mockResolvedValueOnce({ ok: true, data: {} });
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText('Not connected')).toBeTruthy();
  });

  it('a thrown action counts as an error', async () => {
    disconnectGoogle.mockRejectedValueOnce(new Error('network'));
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect and delete data' }));
    expect((await screen.findByRole('alert')).textContent).toContain("Couldn't disconnect");
  });

  it('Cancel closes without calling the action', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(disconnectGoogle).not.toHaveBeenCalled();
  });
});
