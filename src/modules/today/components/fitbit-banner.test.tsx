// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/auth-client', () => ({ sendVerificationEmail: vi.fn() }));

import { AccountBanner } from './fitbit-banner';

afterEach(() => cleanup());

const base = {
  fitbitReconnect: false,
  verified: true,
  signedOut: false,
  email: 'a@example.com',
};

describe('AccountBanner', () => {
  it('shows the Fitbit banner first, with Reconnect leading to the connect route', () => {
    render(<AccountBanner {...base} fitbitReconnect verified={false} />);
    expect(screen.getByText('Fitbit needs reconnecting')).toBeTruthy();
    expect(screen.queryByText('Confirm your email')).toBeNull();
    expect(screen.getByRole('link', { name: 'Reconnect' }).getAttribute('href')).toBe(
      '/api/google/connect',
    );
    expect(screen.getAllByRole('status')).toHaveLength(1);
  });

  it('shows the verify banner when only the email is unconfirmed', () => {
    render(<AccountBanner {...base} verified={false} />);
    expect(screen.getByText('Confirm your email')).toBeTruthy();
    expect(screen.queryByText('Fitbit needs reconnecting')).toBeNull();
  });

  it('shows nothing when all is well, or while signed out', () => {
    const { container, rerender } = render(<AccountBanner {...base} />);
    expect(container.textContent).toBe('');
    rerender(<AccountBanner {...base} fitbitReconnect verified={false} signedOut />);
    expect(container.textContent).toBe('');
  });
});
