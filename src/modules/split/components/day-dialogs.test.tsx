// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/ui/responsive-sheet', () => ({
  ResponsiveSheet: ({ open, children }: { open: boolean; children: React.ReactNode }) =>
    open ? <div role="dialog">{children}</div> : null,
}));
const haptic = vi.hoisted(() => vi.fn());
vi.mock('@/lib/haptics', () => ({ haptic }));

import { ConfirmDelete } from './day-dialogs';

afterEach(() => {
  cleanup();
  haptic.mockReset();
});

function show() {
  const onConfirm = vi.fn();
  const onOpenChange = vi.fn();
  render(
    <ConfirmDelete
      open
      onOpenChange={onOpenChange}
      title="Delete Pull?"
      description="Gone."
      confirmLabel="Delete day"
      onConfirm={onConfirm}
    />,
  );
  return { onConfirm };
}

describe('ConfirmDelete haptics', () => {
  it('confirming gives one warning haptic', () => {
    const { onConfirm } = show();
    fireEvent.click(screen.getByRole('button', { name: 'Delete day' }));
    expect(onConfirm).toHaveBeenCalled();
    expect(haptic).toHaveBeenCalledExactlyOnceWith('warning');
  });

  it('cancelling gives none', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(haptic).not.toHaveBeenCalled();
  });
});
