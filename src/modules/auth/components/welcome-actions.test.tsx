// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/auth-client', () => ({ signIn: { social: vi.fn() } }));

import { WelcomeActions } from './welcome-actions';

afterEach(cleanup);

describe('WelcomeActions (0a)', () => {
  it('shows the agree line, linking the Terms and the Privacy policy', () => {
    render(<WelcomeActions google={false} />);
    const line = screen.getByText(/By continuing you agree to the/);
    expect(line.textContent).toBe('By continuing you agree to the Terms and Privacy policy.');
    expect(screen.getByRole('link', { name: 'Terms' }).getAttribute('href')).toBe('/terms');
    expect(screen.getByRole('link', { name: 'Privacy policy' }).getAttribute('href')).toBe(
      '/privacy',
    );
  });

  it('keeps the agree line with Google on and offline', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    render(<WelcomeActions google />);
    expect(screen.getByRole('link', { name: 'Terms' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Privacy policy' })).toBeTruthy();
    vi.restoreAllMocks();
  });
});
