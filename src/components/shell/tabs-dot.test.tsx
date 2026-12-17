// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({
  default: ({ href, prefetch, ...rest }: React.ComponentProps<'a'> & { prefetch?: boolean }) => (
    <a href={href} data-prefetch={String(prefetch)} {...rest} />
  ),
}));

import { ActivityDotProvider, TabNav } from './tabs';

afterEach(() => cleanup());

describe('the Activity tab dot', () => {
  it('shows only while the connection is expired, with a spoken reason', () => {
    const { container, rerender } = render(
      <ActivityDotProvider expired>
        <TabNav active="today" layout="island" />
      </ActivityDotProvider>,
    );
    expect(container.querySelectorAll('[data-dot]')).toHaveLength(1);
    const tab = screen.getByRole('link', { name: 'Activity, needs reconnecting' });
    expect(tab.querySelector('[data-dot]')).not.toBeNull();
    expect(screen.getByRole('link', { name: 'Today' })).toBeTruthy();

    rerender(
      <ActivityDotProvider expired={false}>
        <TabNav active="today" layout="panel" />
      </ActivityDotProvider>,
    );
    expect(container.querySelectorAll('[data-dot]')).toHaveLength(0);
    expect(screen.getByRole('link', { name: 'Activity' })).toBeTruthy();
  });

  it('is off without a provider', () => {
    const { container } = render(<TabNav active="today" layout="island" />);
    expect(container.querySelectorAll('[data-dot]')).toHaveLength(0);
  });
});
