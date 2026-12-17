// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let online = true;
vi.mock('@/lib/use-online', () => ({ useOnline: () => online }));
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

import { ExportSheet } from './export-sheet';

const counts = {
  sets: 1284,
  daysLogged: 96,
  fitbitDays: 64,
  habits: 6,
  exercises: 24,
  splitDays: 4,
};

const fetchMock = vi.fn();
const clicked: { href: string; download: string }[] = [];

beforeEach(() => {
  online = true;
  vi.stubGlobal('fetch', fetchMock);
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    clicked.push({ href: this.href, download: this.download });
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  fetchMock.mockReset();
  clicked.length = 0;
});

const open = () => render(<ExportSheet open onOpenChange={() => undefined} counts={counts} />);

describe('ExportSheet', () => {
  it("shows JSON chosen, the user's counts and Download", () => {
    open();
    expect(screen.getByRole('radio', { name: /JSON/ }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('radio', { name: /CSV/ }).getAttribute('aria-checked')).toBe('false');
    expect(screen.getByText('1,284 sets')).toBeTruthy();
    expect(screen.getByText('64 Fitbit days (activity, sleep, heart)')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Download' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it("asks for the chosen format, saves under the server's name, then shows name and size", async () => {
    fetchMock.mockResolvedValue(
      new Response('x'.repeat(2048), {
        status: 200,
        headers: { 'Content-Disposition': 'attachment; filename="trackr-export-2026-12-13.zip"' },
      }),
    );
    open();
    fireEvent.click(screen.getByRole('radio', { name: /CSV/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Download' }));
    expect(screen.getByRole('button', { name: /Preparing/ }).getAttribute('aria-busy')).toBe(
      'true',
    );
    await waitFor(() => expect(screen.getByRole('status')).toBeTruthy());
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/export?format=csv');
    expect(clicked).toEqual([{ href: 'blob:x', download: 'trackr-export-2026-12-13.zip' }]);
    expect(screen.getByText('trackr-export-2026-12-13.zip')).toBeTruthy();
    expect(screen.getByText(/2 KB · saved to your downloads/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Download again' })).toBeTruthy();
  });

  it('shows the error with Try again when the file could not be made', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 500 }));
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Download' }));
    expect(await screen.findByText("Couldn't prepare the file")).toBeTruthy();
    expect(screen.getByText('Check your connection and try again.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(clicked).toHaveLength(0);
  });

  it('says to try again in an hour after a 429', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 429 }));
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Download' }));
    expect(await screen.findByText(/Try again in an hour/)).toBeTruthy();
  });

  it('treats a network failure as the error state', async () => {
    fetchMock.mockRejectedValue(new TypeError('offline'));
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Download' }));
    expect(await screen.findByText("Couldn't prepare the file")).toBeTruthy();
  });

  it('does not fetch offline', () => {
    online = false;
    open();
    expect((screen.getByRole('button', { name: 'Download' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(screen.getByText('Needs a connection')).toBeTruthy();
  });
});
