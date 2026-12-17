// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/use-media-query', () => ({ useIsDesktop: () => false }));
vi.mock('@/components/ui/responsive-sheet', () => ({
  ResponsiveSheet: ({ open, children }: { open: boolean; children: React.ReactNode }) =>
    open ? <div role="dialog">{children}</div> : null,
}));
const disconnectGoogle = vi.hoisted(() => vi.fn());
vi.mock('@/modules/activity/actions', () => ({ disconnectGoogle }));
const haptic = vi.hoisted(() => vi.fn());
vi.mock('@/lib/haptics', () => ({ haptic }));

import { DisconnectSheet } from './disconnect-sheet';

afterEach(() => {
  cleanup();
  haptic.mockReset();
  disconnectGoogle.mockReset();
});

describe('DisconnectSheet copy', () => {
  it('says activity, sleep and heart rate go, with the count and range', () => {
    render(
      <DisconnectSheet
        open
        onOpenChange={() => undefined}
        syncedDays={{ count: 64, first: '2026-10-11', last: '2026-12-13' }}
        onDisconnected={() => undefined}
      />,
    );
    expect(
      screen.getByText(/of synced activity, sleep and heart rate \(11 Oct to 13 Dec 2026\)/),
    ).toBeTruthy();
    expect(screen.getByText('64 days')).toBeTruthy();
  });
});

describe('DisconnectSheet haptics', () => {
  it('confirming gives one warning haptic; Cancel gives none', async () => {
    disconnectGoogle.mockResolvedValue({ ok: true, data: {} });
    const onDisconnected = vi.fn();
    render(
      <DisconnectSheet
        open
        onOpenChange={() => undefined}
        syncedDays={{ count: 0, first: null, last: null }}
        onDisconnected={onDisconnected}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(haptic).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect and delete data' }));
    await waitFor(() => expect(onDisconnected).toHaveBeenCalled());
    expect(haptic).toHaveBeenCalledExactlyOnceWith('warning');
  });
});
