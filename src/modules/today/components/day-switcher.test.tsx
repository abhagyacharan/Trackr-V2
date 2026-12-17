// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SplitDayDto } from '../types';

vi.mock('next/link', () => ({
  default: ({ href, ...rest }: React.ComponentProps<'a'>) => <a href={href} {...rest} />,
}));
vi.mock('@/components/ui/responsive-sheet', () => ({
  ResponsiveSheet: ({ open, children }: { open: boolean; children: React.ReactNode }) =>
    open ? <div role="dialog">{children}</div> : null,
}));
const haptic = vi.hoisted(() => vi.fn());
vi.mock('@/lib/haptics', () => ({ haptic }));

import { DaySwitcher } from './day-switcher';

afterEach(() => {
  cleanup();
  haptic.mockReset();
});

const day = (id: string, name: string): SplitDayDto =>
  ({ id, name, isRest: false, exerciseIds: ['a'], lastTrained: null }) as unknown as SplitDayDto;

describe('DaySwitcher haptics', () => {
  it('picking a day gives one select haptic', () => {
    const onPick = vi.fn();
    render(
      <DaySwitcher
        open
        onOpenChange={() => undefined}
        anchorRef={{ current: null }}
        days={[day('d1', 'Push'), day('d2', 'Pull')]}
        shownId="d1"
        nextUpId="d2"
        today="2026-12-13"
        onPick={onPick}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Pull/ }));
    expect(onPick).toHaveBeenCalledWith('d2');
    expect(haptic).toHaveBeenCalledExactlyOnceWith('select');
  });
});
