// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let online = true;
vi.mock('@/lib/use-online', () => ({ useOnline: () => online }));
const sendVerificationEmail = vi.fn();
vi.mock('@/lib/auth-client', () => ({
  sendVerificationEmail: (i: unknown) => sendVerificationEmail(i),
}));
vi.mock('@/components/ui/sonner', () => ({ toast: { error: vi.fn() } }));

import { AccountCard, methodsText } from './account-card';

beforeEach(() => {
  online = true;
  sendVerificationEmail.mockResolvedValue({ error: null });
});
afterEach(() => {
  cleanup();
  sendVerificationEmail.mockReset();
});

describe('methodsText', () => {
  it('names how the user signs in', () => {
    expect(methodsText(['google', 'password'])).toBe('Google and password');
    expect(methodsText(['google'])).toBe('Google');
    expect(methodsText(['password'])).toBe('Password');
  });
});

describe('AccountCard', () => {
  it('shows the initial, the email and Email confirmed', () => {
    render(<AccountCard email="sam@example.com" name="Sam" methods={['google']} emailVerified />);
    expect(screen.getByText('S')).toBeTruthy();
    expect(screen.getByText('sam@example.com')).toBeTruthy();
    expect(screen.getByText('Google')).toBeTruthy();
    expect(screen.getByText('Email confirmed')).toBeTruthy();
  });

  it('offers Resend link when not confirmed, and says Link sent', async () => {
    render(
      <AccountCard email="sam@example.com" name="" methods={['password']} emailVerified={false} />,
    );
    expect(screen.getByText(/Not confirmed/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Resend link' }));
    await waitFor(() => expect(screen.getByText('Link sent')).toBeTruthy());
    expect(sendVerificationEmail).toHaveBeenCalledWith({
      email: 'sam@example.com',
      callbackURL: '/verify',
    });
  });

  it('cannot resend offline', () => {
    online = false;
    render(<AccountCard email="a@b.co" name="A" methods={['password']} emailVerified={false} />);
    expect(
      (screen.getByRole('button', { name: 'Resend link' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });
});
