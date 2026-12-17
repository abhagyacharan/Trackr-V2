// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({
  default: ({ href, ...rest }: React.ComponentProps<'a'>) => <a href={href} {...rest} />,
}));

import { ConnectionRow } from './connection-row';

afterEach(() => cleanup());

const row = (c: Partial<Parameters<typeof ConnectionRow>[0]['connection']>) =>
  render(
    <ConnectionRow
      timeZone="Europe/London"
      connection={{
        status: 'active',
        lastError: null,
        lastSyncedAt: '2026-12-13T18:20:00Z',
        accessEndsAt: null,
        ...c,
      }}
    />,
  );

describe('ConnectionRow (4a)', () => {
  it('Connected · Synced 18:20, linking to 4f', () => {
    row({});
    expect(screen.getByText('Connected')).toBeTruthy();
    expect(screen.getByText('Synced 18:20')).toBeTruthy();
    expect(screen.getByRole('link').getAttribute('href')).toBe('/settings/google');
  });
  it('Reconnect · Access ended Fri 11 Dec', () => {
    row({ status: 'expired', accessEndsAt: '2026-12-11T12:00:00Z' });
    expect(screen.getByText('Reconnect')).toBeTruthy();
    expect(screen.getByText('Access ended Fri 11 Dec')).toBeTruthy();
  });
  it('Not connected, with no second line', () => {
    row({ status: 'none', lastSyncedAt: null });
    expect(screen.getByText('Not connected')).toBeTruthy();
    expect(screen.queryByText(/Synced|Access/)).toBeNull();
  });
  it('Sync failed', () => {
    row({ status: 'error', lastError: 'http_500' });
    expect(screen.getByText('Sync failed')).toBeTruthy();
  });
  it('Connected before the first sync says so', () => {
    row({ lastSyncedAt: null });
    expect(screen.getByText('Not synced yet')).toBeTruthy();
  });
});
